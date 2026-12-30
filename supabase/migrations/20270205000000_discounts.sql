-- Discounts and promo codes: the owner makes a discount (a percent or an amount off a membership) that
-- runs between two days, for everyone or only with a code such as NEWYEAR, with an optional limit on
-- how many times it can be used. The front desk applies it when renewing a member; a member applies it
-- when renewing in the app (with the code, or at once when it needs none). Each payment keeps what was
-- taken off, so the owner sees how often each discount was used and how much it gave away.

create table public.discounts (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  name text not null check (length(name) between 1 and 40),
  -- Null: everyone gets it while it runs. Else members type it in the app.
  code text check (code ~ '^[A-Z0-9]{3,16}$'),
  kind text not null check (kind in ('percent', 'amount')),
  value integer not null,
  starts date not null,
  ends date not null,
  max_uses integer check (max_uses between 1 and 10000),
  -- The owner stopped it early: it can't be used any more.
  stopped_at timestamptz,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  check (ends >= starts and ends - starts <= 366),
  check ((kind = 'percent' and value between 1 and 90) or (kind = 'amount' and value between 100 and 10000000)),
  unique (gym_id, code)
);
create index discounts_gym on public.discounts (gym_id, ends desc);

alter table public.discounts enable row level security;
-- Staff see them all. Members see only those without a code, so a code stays something to be told.
create policy "discount: staff, or members without a code" on public.discounts for select to authenticated
  using ((select private.is_gym_staff(gym_id)) or (code is null and gym_id = (select private.my_gym_id())));
revoke insert, update, delete on public.discounts from authenticated, anon;
create trigger discounts_locked before insert or update or delete on public.discounts
  for each row execute function private.block_locked_gym('gym_id');

alter table public.payments add column discount_id uuid references public.discounts on delete set null;
alter table public.payments add column discount_off integer not null default 0 check (discount_off >= 0);
alter table public.renewal_requests add column discount_id uuid references public.discounts on delete set null;
alter table public.renewal_requests add column discount_off integer not null default 0 check (discount_off >= 0);
create index payments_discount on public.payments (discount_id) where discount_id is not null;

/** What a discount takes off a price. */
create function private.discount_off(d public.discounts, price integer) returns integer
language sql immutable set search_path = '' as $$
  select case when d.kind = 'percent' then round(price * d.value / 100.0)::integer else least(d.value, price) end
$$;

/** Times a discount was used: payments, and in-app renewals waiting for the desk. */
create function private.discount_uses(d uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.payments where discount_id = d)::integer
       + (select count(*) from public.renewal_requests where discount_id = d and status = 'pending')::integer
$$;

/** The discount, locked, if it can be used in gym `g` on `day`; else the reason. */
create function private.usable_discount(d_id uuid, g uuid, day date) returns public.discounts
language plpgsql security definer set search_path = '' as $$
declare
  d public.discounts;
begin
  select * into d from public.discounts where id = d_id and gym_id = g for update;
  if not found then raise exception 'errors.discountCode'; end if;
  if day < d.starts or day > d.ends or d.stopped_at is not null then raise exception 'errors.discountEnded'; end if;
  if d.max_uses is not null and private.discount_uses(d.id) >= d.max_uses then raise exception 'errors.discountUsedUp'; end if;
  return d;
end $$;

/** The owner makes a discount or changes one. A code is kept in capitals; two discounts can't share one. */
create function public.save_discount(
  discount_id uuid, name text, code text, kind text, value integer, starts date, ends date, max_uses integer default null)
returns public.discounts
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  c text := nullif(upper(trim(coalesce(save_discount.code, ''))), '');
  d public.discounts;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  if save_discount.ends is not null and save_discount.ends < private.gym_today(g) then
    raise exception 'errors.discountEnded';
  end if;
  if c is not null and exists (select 1 from public.discounts x where x.gym_id = g and x.code = c
                               and x.id is distinct from save_discount.discount_id) then
    raise exception 'errors.discountCodeTaken';
  end if;
  begin
    if save_discount.discount_id is null then
      insert into public.discounts (gym_id, name, code, kind, value, starts, ends, max_uses, created_by)
        values (g, trim(save_discount.name), c, save_discount.kind, save_discount.value, save_discount.starts, save_discount.ends,
                save_discount.max_uses, private.my_profile_id())
        returning * into d;
    else
      update public.discounts x
         set name = trim(save_discount.name), code = c, kind = save_discount.kind, value = save_discount.value,
             starts = save_discount.starts, ends = save_discount.ends, max_uses = save_discount.max_uses
       where x.id = save_discount.discount_id and x.gym_id = g
      returning * into d;
      if not found then raise exception 'errors.notAllowed'; end if;
    end if;
  exception when check_violation or not_null_violation then
    raise exception 'errors.invalidInput';
  end;
  return d;
end $$;

/** The owner stops a discount now (it stays in the list with what it gave), or deletes one never used. */
create function public.stop_discount(discount_id uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  d public.discounts;
  t date;
begin
  select * into d from public.discounts where id = discount_id for update;
  if not found or not private.is_gym_owner(d.gym_id) then raise exception 'errors.notAllowed'; end if;
  if private.discount_uses(d.id) = 0 then
    delete from public.discounts where id = d.id;
    return 'deleted';
  end if;
  t := private.gym_today(d.gym_id);
  update public.discounts set stopped_at = now(), ends = greatest(starts, least(ends, t)) where id = d.id;
  return 'stopped';
end $$;

/** A member checks a code in the app: the discount, if it can be used today. */
create function public.check_discount_code(code text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  d public.discounts;
begin
  select * into me from public.profiles where auth_user_id = auth.uid();
  if not found then raise exception 'errors.notAllowed'; end if;
  select * into d from public.discounts x where x.gym_id = me.gym_id and x.code = upper(trim(coalesce(check_discount_code.code, '')));
  if not found then raise exception 'errors.discountCode'; end if;
  d := private.usable_discount(d.id, me.gym_id, private.gym_today(me.gym_id));
  return jsonb_build_object('id', d.id, 'name', d.name, 'code', d.code, 'kind', d.kind, 'value', d.value, 'ends', d.ends);
end $$;

/** For each discount: how many times it was used and how much it took off. Owner only. */
create function public.discount_stats()
returns table (discount_id uuid, uses integer, given bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_gym_owner(private.my_gym_id()) then raise exception 'errors.notAllowed'; end if;
  return query
    select d.id, count(p.id)::integer, coalesce(sum(p.discount_off), 0)::bigint
    from public.discounts d left join public.payments p on p.discount_id = d.id
    where d.gym_id = private.my_gym_id()
    group by d.id;
end $$;

-- ---------------------------------------------------------------- renewing at the counter
-- The desk picks a discount and takes it off the price itself (the amount is the price the member pays);
-- `discount_off` is what came off. Not with the comeback offer: one offer at a time.
drop function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid, boolean, integer);
create function public.renew_membership(
  member_id uuid, months integer, amount integer, method public.payment_method, proof text default null,
  transaction_no text default null, allow_repeat boolean default false, at_branch uuid default null,
  request_id uuid default null, happened_at timestamptz default null, membership_type uuid default null,
  comeback boolean default false, owed integer default 0, discount uuid default null, discount_off integer default 0)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  g public.gyms;
  done public.payments;
  t timestamptz;
  bonus integer := 0;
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
     or renew_membership.amount is null or renew_membership.amount < 0
     or renew_membership.owed is null or renew_membership.owed not between 0 and 100000000
     or renew_membership.discount_off is null or renew_membership.discount_off not between 0 and 100000000
     or (renew_membership.discount is null and renew_membership.discount_off > 0)
     or (renew_membership.discount is not null and renew_membership.discount_off < 1) then
    raise exception 'errors.invalidInput';
  end if;
  select * into g from public.gyms where id = p.gym_id;
  if renew_membership.owed > 0 then
    if not g.allow_owing then raise exception 'errors.owingOff'; end if;
    if renew_membership.amount < 1 then raise exception 'errors.invalidInput'; end if;
  end if;
  if renew_membership.membership_type is not null and not exists (
    select 1 from public.membership_types k where k.id = renew_membership.membership_type and k.gym_id = p.gym_id) then
    raise exception 'errors.invalidInput';
  end if;
  if coalesce(renew_membership.comeback, false) then
    if renew_membership.discount is not null then raise exception 'errors.oneDiscount'; end if;
    if g.comeback_kind is null or (t at time zone g.timezone)::date > g.comeback_until then raise exception 'errors.offerEnded'; end if;
    if p.membership_end is null or p.membership_end >= t then raise exception 'errors.offerNotLapsed'; end if;
    if g.comeback_kind = 'days' then bonus := g.comeback_value; end if;
  end if;
  -- On the day it was sold, as with the comeback offer (a payment saved offline keeps its day).
  if renew_membership.discount is not null then
    perform private.usable_discount(renew_membership.discount, p.gym_id, (t at time zone g.timezone)::date);
  end if;
  if proof is not null then perform private.check_proof(proof); end if;
  if not coalesce(allow_repeat, false) and exists (
    select 1 from public.payments x
    where x.gym_id = p.gym_id and x.method = renew_membership.method and x.transaction_no = no
  ) then
    raise exception 'errors.transactionUsed';
  end if;
  update public.profiles
     set membership_end = greatest(coalesce(p.membership_end, t), t) + make_interval(months => renew_membership.months, days => bonus)
   where id = p.id
  returning * into p;
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path, transaction_no, branch_id, paid_at, request_id,
                               membership_type_id, comeback, owed, discount_id, discount_off)
    values (p.gym_id, p.id, renew_membership.amount, renew_membership.method, renew_membership.months, proof, no, at_branch, t,
            renew_membership.request_id, renew_membership.membership_type, coalesce(renew_membership.comeback, false),
            renew_membership.owed, renew_membership.discount, renew_membership.discount_off);
  return p;
end $$;

-- ---------------------------------------------------------------- renewing in the app
-- The member pays the price less the discount: the one with their code, else the best one that needs no
-- code (none with `no_discount`, if they would rather not).
drop function public.request_renewal(integer, public.payment_method, text, text, uuid);
create function public.request_renewal(months integer, method public.payment_method, proof text, transaction_no text,
  membership_type uuid default null, discount_code text default null)
returns public.renewal_requests
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  price integer;
  d public.discounts;
  off integer := 0;
  today date;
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
  today := private.gym_today(p.gym_id);
  if nullif(trim(coalesce(request_renewal.discount_code, '')), '') is not null then
    select * into d from public.discounts x where x.gym_id = p.gym_id and x.code = upper(trim(request_renewal.discount_code));
    if not found then raise exception 'errors.discountCode'; end if;
    d := private.usable_discount(d.id, p.gym_id, today);
  else
    select x.* into d from public.discounts x
      where x.gym_id = p.gym_id and x.code is null and today between x.starts and x.ends and x.stopped_at is null
        and (x.max_uses is null or private.discount_uses(x.id) < x.max_uses)
      order by private.discount_off(x, price) desc limit 1;
    if found then d := private.usable_discount(d.id, p.gym_id, today); end if;
  end if;
  if d.id is not null then off := least(private.discount_off(d, price), price - 1); end if;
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
  insert into public.renewal_requests (gym_id, member_id, months, amount, method, transaction_no, proof_path, membership_type_id,
                                       discount_id, discount_off)
    values (p.gym_id, p.id, request_renewal.months, price - off, request_renewal.method, no, proof, request_renewal.membership_type,
            d.id, off)
    returning * into r;
  perform private.queue_push(
    array(select id from public.profiles where gym_id = p.gym_id and role in ('owner', 'staff')),
    'renewalRequest', jsonb_build_object('name', p.name, 'months', r.months, 'path', '/owner/dashboard'));
  return r;
end $$;

-- The front desk confirms: the payment keeps the type and the discount the member had.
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
  -- The request stops counting as a use as the payment starts to.
  update public.renewal_requests
     set status = 'approved', decided_by = private.my_profile_id(), decided_at = now()
   where id = r.id;
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path, transaction_no, branch_id, membership_type_id,
                               discount_id, discount_off)
    values (r.gym_id, p.id, r.amount, r.method, r.months, r.proof_path, r.transaction_no, at_branch, r.membership_type_id,
            r.discount_id, r.discount_off)
    returning id into pay;
  update public.renewal_requests set payment_id = pay where id = r.id;
  return p;
end $$;

revoke execute on function private.discount_off(public.discounts, integer) from public, anon;
revoke execute on function private.discount_uses(uuid) from public, anon;
revoke execute on function private.usable_discount(uuid, uuid, date) from public, anon;
revoke execute on function public.save_discount(uuid, text, text, text, integer, date, date, integer) from public, anon;
revoke execute on function public.stop_discount(uuid) from public, anon;
revoke execute on function public.check_discount_code(text) from public, anon;
revoke execute on function public.discount_stats() from public, anon;
revoke execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid, boolean, integer, uuid, integer) from public, anon;
revoke execute on function public.request_renewal(integer, public.payment_method, text, text, uuid, text) from public, anon;
grant execute on function public.save_discount(uuid, text, text, text, integer, date, date, integer) to authenticated;
grant execute on function public.stop_discount(uuid) to authenticated;
grant execute on function public.check_discount_code(text) to authenticated;
grant execute on function public.discount_stats() to authenticated;
grant execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid, boolean, integer, uuid, integer) to authenticated;
grant execute on function public.request_renewal(integer, public.payment_method, text, text, uuid, text) to authenticated;
