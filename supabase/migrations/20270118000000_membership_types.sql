-- Membership types. Besides the gym's own prices by months (shown as "Standard"), the owner can add
-- named types with their own prices: Student, Couple, Morning only, Ladies. The front desk picks the
-- type when renewing, a member picks it when renewing in the app, and each payment remembers its type.
-- A member's type is the type of their latest membership payment. The owner sees income by type in the
-- monthly report. A type that was ever paid for is taken off (archived) instead of deleted.

/** Prices like [{"months":1,"price":35000},{"months":3,"price":95000}]: 1 to 12 rows, months 1–36 once each. */
create function private.valid_prices(prices jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(prices) = 'array'
     and jsonb_array_length(prices) between 1 and 12
     and not exists (
       select 1 from jsonb_array_elements(prices) e
       where jsonb_typeof(e -> 'months') <> 'number' or jsonb_typeof(e -> 'price') <> 'number'
          or (e ->> 'months')::numeric not between 1 and 36 or (e ->> 'months')::numeric <> trunc((e ->> 'months')::numeric)
          or (e ->> 'price')::numeric not between 0 and 100000000 or (e ->> 'price')::numeric <> trunc((e ->> 'price')::numeric))
     and (select count(distinct e ->> 'months') from jsonb_array_elements(prices) e) = jsonb_array_length(prices)
$$;

create table public.membership_types (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  name text not null check (length(trim(name)) between 1 and 40),
  -- Who it is for, shown when choosing: "With a student card", "Before 12 noon".
  note text check (length(note) <= 120),
  prices jsonb not null check (private.valid_prices(prices)),
  -- Taken off: no longer sold, old payments keep it.
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp()
);
create index membership_types_gym on public.membership_types (gym_id);
create unique index membership_types_name on public.membership_types (gym_id, lower(trim(name))) where active;

alter table public.membership_types enable row level security;
-- Members read them too: they choose one when renewing in the app.
create policy "membership type: the gym reads" on public.membership_types for select to authenticated
  using (gym_id = (select private.my_gym_id()));
create policy "membership type: owner adds" on public.membership_types for insert to authenticated
  with check ((select private.is_gym_owner(gym_id)));
create policy "membership type: owner edits" on public.membership_types for update to authenticated
  using ((select private.is_gym_owner(gym_id))) with check ((select private.is_gym_owner(gym_id)));
revoke all on public.membership_types from anon, authenticated;
grant select on public.membership_types to authenticated;
grant insert (gym_id, name, note, prices) on public.membership_types to authenticated;
grant update (name, note, prices, active) on public.membership_types to authenticated;
create trigger membership_types_locked before insert or update or delete on public.membership_types
  for each row execute function private.block_locked_gym('gym_id');

alter table public.payments add column membership_type_id uuid references public.membership_types on delete set null;
alter table public.renewal_requests add column membership_type_id uuid references public.membership_types on delete set null;
create index payments_membership_type on public.payments (membership_type_id) where membership_type_id is not null;

/** Deletes a type nobody paid for yet; otherwise takes it off so old payments keep their type. Owner only. */
create function public.remove_membership_type(type_id uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  k public.membership_types;
begin
  select * into k from public.membership_types where id = type_id for update;
  if not found or not private.is_gym_owner(k.gym_id) then raise exception 'errors.notAllowed'; end if;
  if exists (select 1 from public.payments where membership_type_id = k.id)
     or exists (select 1 from public.renewal_requests where membership_type_id = k.id) then
    update public.membership_types set active = false where id = k.id;
    return 'archived';
  end if;
  delete from public.membership_types where id = k.id;
  return 'deleted';
end $$;

/** The price of `months` in a type, or in the gym's standard prices when the type is null. Null: not sold. */
create function private.type_price(g uuid, type_id uuid, months integer) returns integer
language sql stable set search_path = '' as $$
  select case when type_id is null then private.gym_price(g, months) else (
    select (e ->> 'price')::integer
    from public.membership_types k, jsonb_array_elements(k.prices) e
    where k.id = type_id and k.gym_id = g and k.active and (e ->> 'months')::integer = months
    limit 1) end
$$;
revoke execute on function private.type_price(uuid, uuid, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------- renewing at the counter
drop function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz);
create function public.renew_membership(
  member_id uuid, months integer, amount integer, method public.payment_method, proof text default null,
  transaction_no text default null, allow_repeat boolean default false, at_branch uuid default null,
  request_id uuid default null, happened_at timestamptz default null, membership_type uuid default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  done public.payments;
  t timestamptz;
  no text := case when renew_membership.method <> 'cash' then private.clean_transaction_no(renew_membership.transaction_no) end;
begin
  if renew_membership.request_id is not null then
    select * into done from public.payments x where x.request_id = renew_membership.request_id;
    if found then
      return private.front_desk_member(done.member_id);
    end if;
  end if;
  p := private.front_desk_member(renew_membership.member_id);
  t := private.desk_time(happened_at);
  if renew_membership.months is null or renew_membership.months not between 1 and 36
     or renew_membership.amount is null or renew_membership.amount < 0 then
    raise exception 'errors.invalidInput';
  end if;
  -- A type of this gym. One taken off since is still accepted: the desk may have sold it offline.
  if renew_membership.membership_type is not null and not exists (
    select 1 from public.membership_types k where k.id = renew_membership.membership_type and k.gym_id = p.gym_id) then
    raise exception 'errors.invalidInput';
  end if;
  if proof is not null then perform private.check_proof(proof); end if;
  if not coalesce(allow_repeat, false) and exists (
    select 1 from public.payments x
    where x.gym_id = p.gym_id and x.method = renew_membership.method and x.transaction_no = no
  ) then
    raise exception 'errors.transactionUsed';
  end if;
  -- From the current last day if it is still ahead of when they paid, else from when they paid.
  update public.profiles
     set membership_end = greatest(coalesce(p.membership_end, t), t) + make_interval(months => renew_membership.months)
   where id = p.id
  returning * into p;
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path, transaction_no, branch_id, paid_at, request_id, membership_type_id)
    values (p.gym_id, p.id, renew_membership.amount, renew_membership.method, renew_membership.months, proof, no, at_branch, t,
            renew_membership.request_id, renew_membership.membership_type);
  return p;
end $$;

-- ---------------------------------------------------------------- renewing in the app
drop function public.request_renewal(integer, public.payment_method, text, text);
create function public.request_renewal(months integer, method public.payment_method, proof text, transaction_no text,
  membership_type uuid default null)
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
  price := private.type_price(p.gym_id, request_renewal.membership_type, request_renewal.months);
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
  insert into public.renewal_requests (gym_id, member_id, months, amount, method, transaction_no, proof_path, membership_type_id)
    values (p.gym_id, p.id, request_renewal.months, price, request_renewal.method, no, proof, request_renewal.membership_type)
    returning * into r;
  perform private.queue_push(
    array(select id from public.profiles where gym_id = p.gym_id and role in ('owner', 'staff')),
    'renewalRequest', jsonb_build_object('name', p.name, 'months', r.months, 'path', '/owner/dashboard'));
  return r;
end $$;

-- The front desk confirms: the payment keeps the type the member chose.
create or replace function public.approve_renewal(request_id uuid, at_branch uuid default null)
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
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path, transaction_no, branch_id, membership_type_id)
    values (r.gym_id, p.id, r.amount, r.method, r.months, r.proof_path, r.transaction_no, at_branch, r.membership_type_id)
    returning id into pay;
  update public.renewal_requests
     set status = 'approved', payment_id = pay, decided_by = private.my_profile_id(), decided_at = now()
   where id = r.id;
  return p;
end $$;

-- ---------------------------------------------------------------- the owner's report
/** The month's membership income by type (type_id null: the standard prices). Owner only. */
create function public.membership_type_report(month date, branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  m_from timestamptz;
  m_to timestamptz;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if membership_type_report.month is null then raise exception 'errors.invalidInput'; end if;
  m_from := date_trunc('month', membership_type_report.month)::timestamp at time zone g.timezone;
  m_to := (date_trunc('month', membership_type_report.month) + interval '1 month')::timestamp at time zone g.timezone;
  return coalesce((
    select jsonb_agg(jsonb_build_object('type_id', x.type_id, 'name', x.name, 'payments', x.n, 'members', x.members, 'amount', x.amount)
                     order by x.amount desc, x.name nulls first)
    from (
      select p.membership_type_id as type_id, k.name, count(*)::integer as n, count(distinct p.member_id)::integer as members,
             sum(p.amount)::bigint as amount
      from public.payments p left join public.membership_types k on k.id = p.membership_type_id
      where p.gym_id = g.id and p.months is not null and p.paid_at >= m_from and p.paid_at < m_to
        and (membership_type_report.branch is null or p.branch_id = membership_type_report.branch)
      group by p.membership_type_id, k.name
    ) x), '[]'::jsonb);
end $$;

revoke execute on function public.remove_membership_type(uuid) from public, anon;
revoke execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid) from public, anon;
revoke execute on function public.request_renewal(integer, public.payment_method, text, text, uuid) from public, anon;
revoke execute on function public.membership_type_report(date, uuid) from public, anon;
revoke execute on function private.valid_prices(jsonb) from anon;
grant execute on function public.remove_membership_type(uuid) to authenticated;
grant execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid) to authenticated;
grant execute on function public.request_renewal(integer, public.payment_method, text, text, uuid) to authenticated;
grant execute on function public.membership_type_report(date, uuid) to authenticated;
