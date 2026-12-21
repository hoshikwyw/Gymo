-- Transaction numbers of wallet payments, so one transfer cannot quietly pay for two memberships.
-- A number already used for the same wallet in the gym is refused, unless the front desk confirms it
-- (one transfer can honestly pay for two people). The owner sees such payments marked.

alter table public.payments add column transaction_no text;
create index payments_transaction_no on public.payments (gym_id, method, transaction_no) where transaction_no is not null;

-- "၀၁၀၀ 1234-5678" → "010012345678". Null when empty. Must match cleanTransactionNo() in the app.
create function private.clean_transaction_no(no text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  c text := upper(regexp_replace(translate(coalesce(no, ''), '၀၁၂၃၄၅၆၇၈၉', '0123456789'), '[^0-9A-Za-z]', '', 'g'));
begin
  if c = '' then return null; end if;
  if length(c) not between 4 and 40 then raise exception 'errors.transactionNo'; end if;
  return c;
end $$;

-- Same as before, plus the transaction number.
drop function public.renew_membership(uuid, integer, integer, public.payment_method, text);
create function public.renew_membership(
  member_id uuid, months integer, amount integer, method public.payment_method, proof text default null,
  transaction_no text default null, allow_repeat boolean default false)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(renew_membership.member_id);
  no text := case when renew_membership.method <> 'cash' then private.clean_transaction_no(renew_membership.transaction_no) end;
begin
  if renew_membership.months is null or renew_membership.months not between 1 and 36
     or renew_membership.amount is null or renew_membership.amount < 0 then
    raise exception 'errors.invalidInput';
  end if;
  if proof is not null then perform private.check_proof(proof); end if;
  if not coalesce(allow_repeat, false) and exists (
    select 1 from public.payments x
    where x.gym_id = p.gym_id and x.method = renew_membership.method and x.transaction_no = no
  ) then
    raise exception 'errors.transactionUsed';
  end if;
  update public.profiles
     set membership_end = greatest(coalesce(p.membership_end, now()), now())
                          + make_interval(months => renew_membership.months)
   where id = p.id
  returning * into p;
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path, transaction_no)
    values (p.gym_id, p.id, renew_membership.amount, renew_membership.method, renew_membership.months, proof, no);
  return p;
end $$;

-- Adds the number to a recorded wallet payment. Once it has one, only the owner can change or clear it.
create function public.set_transaction_no(payment_id uuid, transaction_no text, allow_repeat boolean default false)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pay public.payments;
  no text := private.clean_transaction_no(set_transaction_no.transaction_no);
begin
  select * into pay from public.payments where id = set_transaction_no.payment_id for update;
  if not found or not private.is_gym_staff(pay.gym_id) then raise exception 'errors.notAllowed'; end if;
  if (pay.transaction_no is not null or no is null) and not private.is_gym_owner(pay.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  if pay.method = 'cash' then raise exception 'errors.invalidInput'; end if;
  if not coalesce(allow_repeat, false) and exists (
    select 1 from public.payments x
    where x.gym_id = pay.gym_id and x.method = pay.method and x.transaction_no = no and x.id <> pay.id
  ) then
    raise exception 'errors.transactionUsed';
  end if;
  update public.payments set transaction_no = no where id = pay.id;
  return pay.id;
end $$;

revoke execute on function private.clean_transaction_no(text) from public, anon, authenticated;
revoke execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean) from public, anon;
revoke execute on function public.set_transaction_no(uuid, text, boolean) from public, anon;
grant execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean) to authenticated;
grant execute on function public.set_transaction_no(uuid, text, boolean) to authenticated;
