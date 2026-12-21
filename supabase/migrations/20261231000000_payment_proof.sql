-- Payment proof: the front desk keeps the member's KBZPay, WavePay or AYA Pay screenshot with the
-- payment. Files live at <gym>/<staff id>/payments/<uuid>.jpg in the photos bucket. Only the gym's
-- staff and the member who paid can open them. Staff add a missing proof; once a payment has one,
-- only the owner can replace or remove it.

alter table public.payments add column proof_path text unique;

-- Checks a file sent as proof: uploaded by the caller, into the payments folder, and really there.
create function private.check_proof(proof text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if proof !~ ('^' || private.my_gym_id() || '/' || private.my_profile_id() || '/payments/[0-9a-f-]{32,36}\.jpg$')
     or not exists (select 1 from storage.objects where bucket_id = 'photos' and name = proof)
     or exists (select 1 from public.payments where proof_path = proof) then
    raise exception 'errors.invalidInput';
  end if;
end $$;

-- Same as before, plus the optional proof.
drop function public.renew_membership(uuid, integer, integer, public.payment_method);
create function public.renew_membership(
  member_id uuid, months integer, amount integer, method public.payment_method, proof text default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(renew_membership.member_id);
begin
  if renew_membership.months is null or renew_membership.months not between 1 and 36
     or renew_membership.amount is null or renew_membership.amount < 0 then
    raise exception 'errors.invalidInput';
  end if;
  if proof is not null then perform private.check_proof(proof); end if;
  update public.profiles
     set membership_end = greatest(coalesce(p.membership_end, now()), now())
                          + make_interval(months => renew_membership.months)
   where id = p.id
  returning * into p;
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path)
    values (p.gym_id, p.id, renew_membership.amount, renew_membership.method, renew_membership.months, proof);
  return p;
end $$;

-- Adds a proof to a recorded payment. The owner may also replace it, or remove it with null.
-- Returns the path of the proof it took the place of, so the app can delete that file.
create function public.set_payment_proof(payment_id uuid, proof text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  pay public.payments;
begin
  select * into pay from public.payments where id = set_payment_proof.payment_id for update;
  if not found or not private.is_gym_staff(pay.gym_id) then raise exception 'errors.notAllowed'; end if;
  if (pay.proof_path is not null or proof is null) and not private.is_gym_owner(pay.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  if proof is not null then perform private.check_proof(proof); end if;
  update public.payments set proof_path = proof where id = pay.id;
  return pay.proof_path;
end $$;

revoke execute on function private.check_proof(text) from public, anon, authenticated;
revoke execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text) from public, anon;
revoke execute on function public.set_payment_proof(uuid, text) from public, anon;
grant execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text) to authenticated;
grant execute on function public.set_payment_proof(uuid, text) to authenticated;

-- ---------------------------------------------------------------- who can open and delete the files
create function private.is_my_payment_proof(file text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.payments where proof_path = file and member_id = private.my_profile_id()
  )
$$;
create function private.is_payment_proof(file text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.payments where proof_path = file)
$$;
revoke execute on function private.is_my_payment_proof(text) from public, anon;
revoke execute on function private.is_payment_proof(text) from public, anon;
grant execute on function private.is_my_payment_proof(text) to authenticated;
grant execute on function private.is_payment_proof(text) to authenticated;

drop policy "photos: gym reads" on storage.objects;
create policy "photos: gym reads" on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = (select private.my_gym_id())::text
    and case coalesce((storage.foldername(name))[3], '')
      when 'private' then (storage.foldername(name))[2] = (select private.my_profile_id())::text
      when 'payments' then (select private.is_gym_staff(private.my_gym_id())) or private.is_my_payment_proof(name)
      else true
    end
  );

-- A proof in use is evidence: whoever uploaded it cannot delete the file, only the owner can.
drop policy "photos: delete own or as owner" on storage.objects;
create policy "photos: delete own or as owner" on storage.objects for delete to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = (select private.my_gym_id())::text
    and ((select private.is_gym_owner(private.my_gym_id()))
         or ((storage.foldername(name))[2] = (select private.my_profile_id())::text and not private.is_payment_proof(name)))
  );
