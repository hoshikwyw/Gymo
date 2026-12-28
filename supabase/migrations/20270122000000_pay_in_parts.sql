-- Paying in parts. When the owner allows it, the front desk can renew a membership with only part of
-- the price paid now: the membership runs in full, and the rest is owed. Later payments toward it are
-- taken at the desk (cash or a wallet) until nothing is left.
--
-- A renewal keeps what was still owed when it was sold (payments.owed). A later payment toward it is
-- its own payment row that points at the renewal (payments.pays_off): it has no months and no training
-- sessions, so it counts as income, goes into the cash drawer and profit like any payment, but adds no
-- membership time and is not a "first membership payment" for referrals. What is left on a renewal is
-- its owed amount less the payments toward it.

-- ---------------------------------------------------------------- the owner's switch
alter table public.gyms add column allow_owing boolean not null default false;

/** The owner lets the front desk take part payments, or stops it (what is owed can still be paid). */
create function public.set_allow_owing(allow boolean)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if set_allow_owing.allow is null then raise exception 'errors.invalidInput'; end if;
  update public.gyms set allow_owing = set_allow_owing.allow where id = g.id returning * into g;
  return g;
end $$;

-- ---------------------------------------------------------------- what is owed
alter table public.payments add column owed integer not null default 0 check (owed between 0 and 100000000);
alter table public.payments add column pays_off uuid references public.payments on delete cascade;
create index payments_pays_off on public.payments (pays_off) where pays_off is not null;
create index payments_owed on public.payments (gym_id) where owed > 0;

-- A payment is for months of membership, a training pack, or toward what a renewal left owed.
alter table public.payments drop constraint payments_months_or_training;
alter table public.payments add constraint payments_one_kind check (num_nonnulls(months, pt_sessions, pays_off) = 1);
-- Only a renewal can leave something owed.
alter table public.payments add constraint payments_owed_on_membership check (owed = 0 or months is not null);

/** What is still owed on a renewal: its owed amount less the payments toward it. */
create function private.owed_left(payment uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, p.owed - coalesce((select sum(x.amount) from public.payments x where x.pays_off = p.id), 0))::integer
  from public.payments p where p.id = payment
$$;
revoke execute on function private.owed_left(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- renewing with part paid
drop function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid, boolean);
create function public.renew_membership(
  member_id uuid, months integer, amount integer, method public.payment_method, proof text default null,
  transaction_no text default null, allow_repeat boolean default false, at_branch uuid default null,
  request_id uuid default null, happened_at timestamptz default null, membership_type uuid default null,
  comeback boolean default false, owed integer default 0)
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
     or renew_membership.owed is null or renew_membership.owed not between 0 and 100000000 then
    raise exception 'errors.invalidInput';
  end if;
  select * into g from public.gyms where id = p.gym_id;
  -- Something left to pay later: only when the owner allows it, and something must be paid now.
  if renew_membership.owed > 0 then
    if not g.allow_owing then raise exception 'errors.owingOff'; end if;
    if renew_membership.amount < 1 then raise exception 'errors.invalidInput'; end if;
  end if;
  -- A type of this gym. One taken off since is still accepted: the desk may have sold it offline.
  if renew_membership.membership_type is not null and not exists (
    select 1 from public.membership_types k where k.id = renew_membership.membership_type and k.gym_id = p.gym_id) then
    raise exception 'errors.invalidInput';
  end if;
  -- The comeback offer: for a membership that had ended, while the offer runs (on the day it was sold).
  -- The desk already took a percent or amount off the price; free days are added here.
  if coalesce(renew_membership.comeback, false) then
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
                               membership_type_id, comeback, owed)
    values (p.gym_id, p.id, renew_membership.amount, renew_membership.method, renew_membership.months, proof, no, at_branch, t,
            renew_membership.request_id, renew_membership.membership_type, coalesce(renew_membership.comeback, false),
            renew_membership.owed);
  return p;
end $$;

-- ---------------------------------------------------------------- paying toward it
/**
 * The front desk takes a payment toward what a renewal left owed: up to what is left. Works with the
 * owner's switch off too, so what is owed can always be paid. Saved offline and sent again (same
 * request id): recorded once. Returns what is still owed after it.
 */
create function public.pay_owed(
  payment_id uuid, amount integer, method public.payment_method, proof text default null,
  transaction_no text default null, allow_repeat boolean default false, at_branch uuid default null,
  request_id uuid default null, happened_at timestamptz default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r public.payments;
  prior uuid;
  p public.profiles;
  t timestamptz;
  left_now integer;
  no text := case when pay_owed.method <> 'cash' then private.clean_transaction_no(pay_owed.transaction_no) end;
begin
  if pay_owed.request_id is not null and exists (select 1 from public.payments x where x.request_id = pay_owed.request_id) then
    select x.pays_off into prior from public.payments x where x.request_id = pay_owed.request_id;
    return coalesce(private.owed_left(prior), 0);
  end if;
  select * into r from public.payments x where x.id = pay_owed.payment_id;
  if not found or r.member_id is null then raise exception 'errors.notFound'; end if;
  -- Staff of the member's gym only.
  p := private.front_desk_member(r.member_id);
  if r.gym_id <> p.gym_id then raise exception 'errors.notAllowed'; end if;
  t := private.desk_time(happened_at);
  if pay_owed.amount is null or pay_owed.amount < 1 then raise exception 'errors.invalidInput'; end if;
  -- One at a time per renewal, so two phones can't both take the last part.
  perform 1 from public.payments x where x.id = r.id for update;
  left_now := private.owed_left(r.id);
  if left_now = 0 then raise exception 'errors.owedPaid'; end if;
  if pay_owed.amount > left_now then raise exception 'errors.owedTooMuch'; end if;
  if proof is not null then perform private.check_proof(proof); end if;
  if not coalesce(allow_repeat, false) and exists (
    select 1 from public.payments x where x.gym_id = p.gym_id and x.method = pay_owed.method and x.transaction_no = no
  ) then
    raise exception 'errors.transactionUsed';
  end if;
  insert into public.payments (gym_id, member_id, amount, method, pays_off, proof_path, transaction_no, branch_id, paid_at, request_id)
    values (p.gym_id, p.id, pay_owed.amount, pay_owed.method, r.id, proof, no, at_branch, t, pay_owed.request_id);
  return left_now - pay_owed.amount;
end $$;

-- ---------------------------------------------------------------- the member hears about it
-- A renewal: the membership's new last day, and what is still owed if part was left. A payment toward
-- what is owed: how much came in and what is left. A training pack sends nothing, as before.
create or replace function private.push_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  last_day date;
begin
  if new.pays_off is not null then
    perform private.queue_push(array[new.member_id], 'owedPaid',
      jsonb_build_object('amount', new.amount, 'left', private.owed_left(new.pays_off), 'path', '/member/me'));
    return null;
  end if;
  if new.months is null then return null; end if;
  select (p.membership_end at time zone g.timezone)::date into last_day
  from public.profiles p join public.gyms g on g.id = p.gym_id
  where p.id = new.member_id and p.membership_end is not null;
  if last_day is not null then
    perform private.queue_push(array[new.member_id], 'renewed',
      jsonb_build_object('date', last_day, 'path', '/member/me') || case when new.owed > 0 then jsonb_build_object('owed', new.owed) else '{}'::jsonb end);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- reminders about it
alter table public.reminders drop constraint reminders_kind_check;
alter table public.reminders add constraint reminders_kind_check check (kind in ('renewal', 'winback', 'owed'));

drop function public.log_reminder(uuid, text);
/** Logs a reminder sent from the phone: about renewing (default) or about what is owed. */
create function public.log_reminder(member_id uuid, channel text, kind text default 'renewal')
returns public.reminders
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(log_reminder.member_id);
  r public.reminders;
begin
  if log_reminder.channel is null or log_reminder.channel not in ('sms', 'viber')
     or log_reminder.kind is null or log_reminder.kind not in ('renewal', 'owed') then
    raise exception 'errors.invalidInput';
  end if;
  insert into public.reminders (gym_id, member_id, sent_by, channel, kind)
    values (p.gym_id, p.id, private.my_profile_id(), log_reminder.channel, log_reminder.kind)
    returning * into r;
  return r;
end $$;

revoke execute on function public.set_allow_owing(boolean) from public, anon;
revoke execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid, boolean, integer) from public, anon;
revoke execute on function public.pay_owed(uuid, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz) from public, anon;
revoke execute on function public.log_reminder(uuid, text, text) from public, anon;
grant execute on function public.set_allow_owing(boolean) to authenticated;
grant execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, uuid, boolean, integer) to authenticated;
grant execute on function public.pay_owed(uuid, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz) to authenticated;
grant execute on function public.log_reminder(uuid, text, text) to authenticated;
