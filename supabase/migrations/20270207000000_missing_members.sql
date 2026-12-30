-- Members about to quit: paid-up members who have not come for a while (10 days unless the owner picks
-- 5 to 60), found while their membership still runs, before win-back is the only way left. The owner
-- and front desk see them on Home > Not coming, longest away first, and message several at once by SMS
-- or Viber from their own phone, or in the app (a notification to members who use it). Each message is
-- logged as a "missing" reminder. The owner sees how many messaged members came back within 14 days.

-- ---------------------------------------------------------------- how long is too long
alter table public.gyms add column missing_days integer not null default 10 check (missing_days between 5 and 60);

/** The owner sets after how many days away a paid-up member shows on the list. */
create function public.set_missing_days(days integer)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if set_missing_days.days is null or set_missing_days.days not between 5 and 60 then raise exception 'errors.invalidInput'; end if;
  update public.gyms set missing_days = set_missing_days.days where id = g.id returning * into g;
  return g;
end $$;

-- ---------------------------------------------------------------- who is missing
/**
 * Paid-up members (not paused) who have not checked in for the gym's missing days or more: their last
 * visit (null if they never came) and how many days away, counted from the last visit or, for someone
 * who never came, from when they were added. Longest away first. For the owner and front desk.
 */
create function public.missing_members()
returns table (member_id uuid, last_visit timestamptz, days integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  today date;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_staff(g.id) then raise exception 'errors.notAllowed'; end if;
  today := private.gym_today(g.id);
  return query
    select x.id, x.last_visit, x.days from (
      select p.id, v.last_visit,
             (today - (coalesce(v.last_visit, p.created_at) at time zone g.timezone)::date)::integer as days
      from public.profiles p
      left join lateral (select max(c.at) as last_visit from public.check_ins c where c.member_id = p.id) v on true
      where p.gym_id = g.id and p.role = 'member' and p.membership_end >= now()
        and (p.paused_until is null or p.paused_until < today)
    ) x
    where x.days >= g.missing_days
    order by x.days desc, x.id;
end $$;

-- ---------------------------------------------------------------- messaging them
alter table public.reminders drop constraint reminders_kind_check;
alter table public.reminders add constraint reminders_kind_check check (kind in ('renewal', 'winback', 'owed', 'missing'));
alter table public.reminders drop constraint reminders_channel_check;
alter table public.reminders add constraint reminders_channel_check check (channel in ('sms', 'viber', 'app'));
create index reminders_missing on public.reminders (gym_id, created_at) where kind = 'missing';

/**
 * Logs one "missing" message for each member it went to. In the app ('app'), each member gets a
 * notification; they all need a Gymo login. Returns how many.
 */
create function public.log_missing(member_ids uuid[], channel text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  m uuid;
  p public.profiles;
  people uuid[] := '{}';
  n integer := 0;
begin
  if channel is null or channel not in ('sms', 'viber', 'app') or coalesce(cardinality(member_ids), 0) not between 1 and 200 then
    raise exception 'errors.invalidInput';
  end if;
  foreach m in array (select array_agg(distinct x) from unnest(member_ids) x) loop
    p := private.front_desk_member(m);
    if log_missing.channel = 'app' and p.auth_user_id is null then raise exception 'errors.noAppAccount'; end if;
    insert into public.reminders (gym_id, member_id, sent_by, channel, kind)
      values (p.gym_id, p.id, private.my_profile_id(), log_missing.channel, 'missing');
    people := people || p.id;
    n := n + 1;
  end loop;
  if log_missing.channel = 'app' then
    perform private.queue_push(people, 'missYou',
      jsonb_build_object('gym', (select name from public.gyms where id = p.gym_id), 'path', '/member/today'));
  end if;
  return n;
end $$;

-- ---------------------------------------------------------------- did it work
/** For one month: how many members were messaged, and how many of them came within 14 days after. Owner only. */
create function public.missing_report(month date)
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
  if missing_report.month is null then raise exception 'errors.invalidInput'; end if;
  m_from := date_trunc('month', missing_report.month)::timestamp at time zone g.timezone;
  m_to := (date_trunc('month', missing_report.month) + interval '1 month')::timestamp at time zone g.timezone;
  with messaged as (
    select r.member_id, min(r.created_at) as first_at from public.reminders r
    where r.gym_id = g.id and r.kind = 'missing' and r.created_at >= m_from and r.created_at < m_to
    group by r.member_id
  )
  select jsonb_build_object(
    'messaged', (select count(*) from messaged),
    'came_back', (select count(*) from messaged x where exists (
      select 1 from public.check_ins c where c.member_id = x.member_id and c.at > x.first_at and c.at < x.first_at + interval '14 days'))
  ) into result;
  return result;
end $$;

revoke execute on function public.set_missing_days(integer) from public, anon;
revoke execute on function public.missing_members() from public, anon;
revoke execute on function public.log_missing(uuid[], text) from public, anon;
revoke execute on function public.missing_report(date) from public, anon;
grant execute on function public.set_missing_days(integer) to authenticated;
grant execute on function public.missing_members() to authenticated;
grant execute on function public.log_missing(uuid[], text) to authenticated;
grant execute on function public.missing_report(date) to authenticated;
