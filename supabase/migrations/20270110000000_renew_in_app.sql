-- Members renew in the app. The owner lists the gym's wallet accounts (KBZPay, WavePay, AYA Pay);
-- a member picks how many months, pays the gym's price to one of them in their wallet app, and sends
-- the screenshot and transaction number. The front desk checks it against the wallet and confirms
-- (the membership is extended and the payment recorded, as at the counter) or turns it down with a
-- reason. Paying the gym for a real-world membership is fine in the phone apps' stores.

-- ---------------------------------------------------------------- where members pay the gym
create table public.gym_pay_to (
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  method public.payment_method not null check (method <> 'cash'),
  account_name text not null check (length(trim(account_name)) between 1 and 80),
  account_no text not null check (length(trim(account_no)) between 3 and 40),
  updated_at timestamptz not null default now(),
  primary key (gym_id, method)
);
alter table public.gym_pay_to enable row level security;
create policy "pay to gym: gym reads" on public.gym_pay_to for select to authenticated
  using (gym_id = (select private.my_gym_id()));
create policy "pay to gym: owner adds" on public.gym_pay_to for insert to authenticated
  with check ((select private.is_gym_owner(gym_id)));
create policy "pay to gym: owner edits" on public.gym_pay_to for update to authenticated
  using ((select private.is_gym_owner(gym_id))) with check ((select private.is_gym_owner(gym_id)));
create policy "pay to gym: owner deletes" on public.gym_pay_to for delete to authenticated
  using ((select private.is_gym_owner(gym_id)));
grant select, insert, update, delete on public.gym_pay_to to authenticated;
revoke all on public.gym_pay_to from anon;
create trigger gym_pay_to_locked before insert or update or delete on public.gym_pay_to
  for each row execute function private.block_locked_gym('gym_id');

-- ---------------------------------------------------------------- renewal requests
create table public.renewal_requests (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  months integer not null check (months between 1 and 36),
  amount integer not null check (amount > 0),
  method public.payment_method not null check (method <> 'cash'),
  transaction_no text not null,
  proof_path text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  -- Why the front desk turned it down, shown to the member.
  note text check (length(note) <= 200),
  payment_id uuid references public.payments on delete set null,
  decided_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index renewal_requests_gym on public.renewal_requests (gym_id, status, created_at);
create index renewal_requests_member on public.renewal_requests (member_id, created_at desc);
-- One waiting request per member, so the same months are never confirmed twice.
create unique index renewal_requests_one_pending on public.renewal_requests (member_id) where status = 'pending';

alter table public.renewal_requests enable row level security;
create policy "renewal: own or front desk reads" on public.renewal_requests for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_staff(gym_id)));
grant select on public.renewal_requests to authenticated;
revoke all on public.renewal_requests from anon;
create trigger renewal_requests_locked before insert or update or delete on public.renewal_requests
  for each row execute function private.block_locked_gym('gym_id');

-- The gym's price for a number of months, or null when it has no such option.
create function private.gym_price(g uuid, months integer) returns integer
language sql stable set search_path = '' as $$
  select (e ->> 'price')::integer
  from public.gyms, jsonb_array_elements(pricing) e
  where id = g and (e ->> 'months')::integer = months
  limit 1
$$;

-- A member sends a renewal: months at the gym's price, paid by wallet, with the screenshot
-- (uploaded to <gym>/<member>/payments/ first) and the transaction number.
create function public.request_renewal(months integer, method public.payment_method, proof text, transaction_no text)
returns public.renewal_requests
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  price integer;
  no text := private.clean_transaction_no(request_renewal.transaction_no);
  r public.renewal_requests;
begin
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found or p.role <> 'member' then raise exception 'errors.notAllowed'; end if;
  if method = 'cash' or not exists (select 1 from public.gym_pay_to t where t.gym_id = p.gym_id and t.method = request_renewal.method) then
    raise exception 'errors.invalidInput';
  end if;
  price := private.gym_price(p.gym_id, request_renewal.months);
  if price is null or price <= 0 then raise exception 'errors.invalidInput'; end if;
  if proof is null or proof !~ ('^' || p.gym_id || '/' || p.id || '/payments/[0-9a-f-]{32,36}\.jpg$')
     or not exists (select 1 from storage.objects where bucket_id = 'photos' and name = proof)
     or exists (select 1 from public.payments where proof_path = proof) then
    raise exception 'errors.proofRequired';
  end if;
  if no is null then raise exception 'errors.transactionNo'; end if;
  if exists (select 1 from public.payments x where x.gym_id = p.gym_id and x.method = request_renewal.method and x.transaction_no = no)
     or exists (select 1 from public.renewal_requests x where x.gym_id = p.gym_id and x.method = request_renewal.method
                and x.transaction_no = no and x.status in ('pending', 'approved')) then
    raise exception 'errors.transactionUsed';
  end if;
  if exists (select 1 from public.renewal_requests where member_id = p.id and status = 'pending') then
    raise exception 'errors.renewalPending';
  end if;
  insert into public.renewal_requests (gym_id, member_id, months, amount, method, transaction_no, proof_path)
    values (p.gym_id, p.id, request_renewal.months, price, request_renewal.method, no, proof)
    returning * into r;
  perform private.queue_push(
    array(select id from public.profiles where gym_id = p.gym_id and role in ('owner', 'staff')),
    'renewalRequest', jsonb_build_object('name', p.name, 'months', r.months, 'path', '/owner/dashboard'));
  return r;
end $$;

-- The member takes back a request nobody has looked at yet (wrong screenshot, wrong months).
create function public.cancel_renewal(request_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  update public.renewal_requests set status = 'cancelled', decided_at = now()
   where id = request_id and status = 'pending' and member_id = private.my_profile_id();
  if not found then raise exception 'errors.notAllowed'; end if;
  return request_id;
end $$;

-- The front desk confirms: the same as renewing at the counter, with the member's screenshot and
-- number. The payment counts at `at_branch` (default: the desk's branch, else the member's).
create function public.approve_renewal(request_id uuid, at_branch uuid default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  r public.renewal_requests;
  p public.profiles;
  pay uuid;
begin
  select * into r from public.renewal_requests where id = request_id for update;
  if not found or not private.is_gym_staff(r.gym_id) then raise exception 'errors.notAllowed'; end if;
  if r.status <> 'pending' then raise exception 'errors.renewalDecided'; end if;
  p := private.front_desk_member(r.member_id);
  if exists (select 1 from public.payments x where x.gym_id = r.gym_id and x.method = r.method and x.transaction_no = r.transaction_no) then
    raise exception 'errors.transactionUsed';
  end if;
  update public.profiles
     set membership_end = greatest(coalesce(p.membership_end, now()), now()) + make_interval(months => r.months)
   where id = p.id
  returning * into p;
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path, transaction_no, branch_id)
    values (r.gym_id, p.id, r.amount, r.method, r.months, r.proof_path, r.transaction_no, at_branch)
    returning id into pay;
  update public.renewal_requests
     set status = 'approved', payment_id = pay, decided_by = private.my_profile_id(), decided_at = now()
   where id = r.id;
  return p;
end $$;

-- The front desk turns a request down, with a reason the member sees (and gets as a push).
create function public.reject_renewal(request_id uuid, reason text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.renewal_requests;
begin
  select * into r from public.renewal_requests where id = request_id for update;
  if not found or not private.is_gym_staff(r.gym_id) then raise exception 'errors.notAllowed'; end if;
  if r.status <> 'pending' then raise exception 'errors.renewalDecided'; end if;
  if coalesce(trim(reason), '') = '' or length(trim(reason)) > 200 then raise exception 'errors.required'; end if;
  update public.renewal_requests
     set status = 'rejected', note = trim(reason), decided_by = private.my_profile_id(), decided_at = now()
   where id = r.id;
  perform private.queue_push(array[r.member_id], 'renewalRejected', jsonb_build_object('reason', trim(reason), 'path', '/member/me'));
  return r.id;
end $$;

-- ---------------------------------------------------------------- the screenshots
-- A member opens the screenshots of their own requests; a screenshot in a request is evidence and
-- cannot be deleted by the member (the owner still can).
create or replace function private.is_my_payment_proof(file text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.payments where proof_path = file and member_id = private.my_profile_id())
      or exists (select 1 from public.renewal_requests where proof_path = file and member_id = private.my_profile_id())
$$;
create or replace function private.is_payment_proof(file text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.payments where proof_path = file)
      or exists (select 1 from public.subscription_payments where proof_path = file)
      or exists (select 1 from public.renewal_requests where proof_path = file)
$$;

-- ---------------------------------------------------------------- grants
revoke execute on function private.gym_price(uuid, integer) from public, anon, authenticated;
revoke execute on function public.request_renewal(integer, public.payment_method, text, text) from public, anon;
revoke execute on function public.cancel_renewal(uuid) from public, anon;
revoke execute on function public.approve_renewal(uuid, uuid) from public, anon;
revoke execute on function public.reject_renewal(uuid, text) from public, anon;
grant execute on function public.request_renewal(integer, public.payment_method, text, text) to authenticated;
grant execute on function public.cancel_renewal(uuid) to authenticated;
grant execute on function public.approve_renewal(uuid, uuid) to authenticated;
grant execute on function public.reject_renewal(uuid, text) to authenticated;
