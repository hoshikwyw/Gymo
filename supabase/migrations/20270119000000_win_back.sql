-- Win back lapsed members. The owner and front desk see members whose membership ended in the last 90
-- days and message several at once from their own phone (SMS or Viber, like renewal reminders), each
-- logged as a "winback" message. The owner can set a comeback offer (a percent off, an amount off or free
-- days, until a date) that the desk applies when such a member renews; the payment is marked as a
-- comeback. The owner sees how many messaged members came back and what they paid.

-- ---------------------------------------------------------------- the comeback offer
alter table public.gyms add column comeback_kind text check (comeback_kind in ('percent', 'amount', 'days'));
alter table public.gyms add column comeback_value integer;
alter table public.gyms add column comeback_until date;
alter table public.gyms add constraint gyms_comeback check (
  (comeback_kind is null and comeback_value is null and comeback_until is null)
  or (comeback_until is not null and (
       (comeback_kind = 'percent' and comeback_value between 1 and 90)
    or (comeback_kind = 'amount' and comeback_value between 1 and 10000000)
    or (comeback_kind = 'days' and comeback_value between 1 and 60))));

/** The owner sets the comeback offer, or turns it off with a null kind. */
create function public.set_comeback_offer(kind text, value integer, until date)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
begin
  select * into g from public.gyms where id = private.my_gym_id() for update;
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if kind is not null and (until is null or until < private.gym_today(g.id)) then raise exception 'errors.offerEnded'; end if;
  begin
    update public.gyms
       set comeback_kind = kind,
           comeback_value = case when kind is null then null else value end,
           comeback_until = case when kind is null then null else until end
     where id = g.id
    returning * into g;
  exception when check_violation then
    raise exception 'errors.invalidInput';
  end;
  return g;
end $$;

-- ---------------------------------------------------------------- win-back messages
alter table public.reminders add column kind text not null default 'renewal' check (kind in ('renewal', 'winback'));
create index reminders_winback on public.reminders (gym_id, created_at) where kind = 'winback';

/** Logs one win-back message for each member it went to (one SMS can go to several). Returns how many. */
create function public.log_winback(member_ids uuid[], channel text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  m uuid;
  p public.profiles;
  n integer := 0;
begin
  if channel is null or channel not in ('sms', 'viber') or coalesce(cardinality(member_ids), 0) not between 1 and 200 then
    raise exception 'errors.invalidInput';
  end if;
  foreach m in array (select array_agg(distinct x) from unnest(member_ids) x) loop
    p := private.front_desk_member(m);
    insert into public.reminders (gym_id, member_id, sent_by, channel, kind)
      values (p.gym_id, p.id, private.my_profile_id(), log_winback.channel, 'winback');
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- renewing with the offer
alter table public.payments add column comeback boolean not null default false;

drop function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid);
create function public.renew_membership(
  member_id uuid, months integer, amount integer, method public.payment_method, proof text default null,
  transaction_no text default null, allow_repeat boolean default false, at_branch uuid default null,
  request_id uuid default null, happened_at timestamptz default null, membership_type uuid default null,
  comeback boolean default false)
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
     or renew_membership.amount is null or renew_membership.amount < 0 then
    raise exception 'errors.invalidInput';
  end if;
  -- A type of this gym. One taken off since is still accepted: the desk may have sold it offline.
  if renew_membership.membership_type is not null and not exists (
    select 1 from public.membership_types k where k.id = renew_membership.membership_type and k.gym_id = p.gym_id) then
    raise exception 'errors.invalidInput';
  end if;
  -- The comeback offer: for a membership that had ended, while the offer runs (on the day it was sold).
  -- The desk already took a percent or amount off the price; free days are added here.
  if coalesce(renew_membership.comeback, false) then
    select * into g from public.gyms where id = p.gym_id;
    if g.comeback_kind is null or (t at time zone g.timezone)::date > g.comeback_until then raise exception 'errors.offerEnded'; end if;
    if p.membership_end is null or p.membership_end >= t then raise exception 'errors.offerNotLapsed'; end if;
    if g.comeback_kind = 'days' then bonus := g.comeback_value; end if;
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
     set membership_end = greatest(coalesce(p.membership_end, t), t) + make_interval(months => renew_membership.months, days => bonus)
   where id = p.id
  returning * into p;
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path, transaction_no, branch_id, paid_at, request_id,
                               membership_type_id, comeback)
    values (p.gym_id, p.id, renew_membership.amount, renew_membership.method, renew_membership.months, proof, no, at_branch, t,
            renew_membership.request_id, renew_membership.membership_type, coalesce(renew_membership.comeback, false));
  return p;
end $$;

-- ---------------------------------------------------------------- the owner's numbers
/**
 * The month's win-back: members messaged, how many of them renewed within 30 days of their first
 * message that month, what those renewals brought in, and how many renewals used the comeback offer.
 */
create function public.winback_report(month date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  m_from timestamptz;
  m_to timestamptz;
  result jsonb;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if winback_report.month is null then raise exception 'errors.invalidInput'; end if;
  m_from := date_trunc('month', winback_report.month)::timestamp at time zone g.timezone;
  m_to := (date_trunc('month', winback_report.month) + interval '1 month')::timestamp at time zone g.timezone;
  with messaged as (
    select member_id, min(created_at) as first_at from public.reminders
    where gym_id = g.id and kind = 'winback' and created_at >= m_from and created_at < m_to
    group by member_id
  ), back as (
    select m.member_id, (select sum(p.amount) from public.payments p
      where p.member_id = m.member_id and p.months is not null and p.paid_at >= m.first_at and p.paid_at < m.first_at + interval '30 days') as paid
    from messaged m
  )
  select jsonb_build_object(
    'messaged', (select count(*) from messaged),
    'came_back', (select count(*) from back where paid is not null),
    'amount', coalesce((select sum(paid) from back), 0),
    'offers', (select count(*) from public.payments where gym_id = g.id and comeback and paid_at >= m_from and paid_at < m_to)
  ) into result;
  return result;
end $$;

revoke execute on function public.set_comeback_offer(text, integer, date) from public, anon;
revoke execute on function public.log_winback(uuid[], text) from public, anon;
revoke execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid, boolean) from public, anon;
revoke execute on function public.winback_report(date) from public, anon;
grant execute on function public.set_comeback_offer(text, integer, date) to authenticated;
grant execute on function public.log_winback(uuid[], text) to authenticated;
grant execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid, boolean) to authenticated;
grant execute on function public.winback_report(date) to authenticated;
