-- How busy is it now: members see how many people came in the last 90 minutes (check-ins and day-pass
-- visits, at their branch) and how busy each hour of today's weekday usually is (the last four of
-- them), so they can pick a quiet time. Only counts, never names. The owner can turn it off for members.

alter table public.gyms add column show_busy boolean not null default true;

/** The owner shows members how busy the gym is, or stops it. */
create function public.set_show_busy(show boolean)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if set_show_busy.show is null then raise exception 'errors.invalidInput'; end if;
  update public.gyms set show_busy = set_show_busy.show where id = g.id returning * into g;
  return g;
end $$;

/** Visits (check-ins and day-pass visits) to a gym, at one branch or all of them, from a time to another. */
create function private.visits_between(g uuid, b uuid, since timestamptz, till timestamptz)
returns table (at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.at from public.check_ins c
    where c.gym_id = g and c.at >= since and c.at < till and (b is null or c.branch_id = b)
  union all
  select v.at from public.day_pass_visits v
    where v.gym_id = g and v.at >= since and v.at < till and (b is null or v.branch_id = b)
$$;

/**
 * How busy the gym is: `now`, the visits in the last 90 minutes; `hours`, the visits in each hour of
 * today's weekday on average over the last four weeks (today left out); `hour`, the hour it is now in
 * the gym's time zone. At a branch: the one given, else the person's own (owners: the whole gym).
 * Members get null when the owner turned it off.
 */
create function public.gym_busy(at_branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles;
  gym public.gyms;
  b uuid;
  local timestamp;
  today date;
  hours numeric[];
begin
  select * into me from public.profiles where auth_user_id = auth.uid();
  if not found or me.gym_id is null then raise exception 'errors.notAllowed'; end if;
  select * into gym from public.gyms where id = me.gym_id;
  if not gym.show_busy and me.role = 'member' then return null; end if;
  b := coalesce(at_branch, me.branch_id);
  if b is not null and not exists (select 1 from public.branches where id = b and gym_id = gym.id) then
    raise exception 'errors.notAllowed';
  end if;
  local := now() at time zone gym.timezone;
  today := local::date;
  select array_agg(coalesce(round(x.n / 4.0, 1), 0) order by h.h) into hours
  from generate_series(0, 23) h(h)
  left join (
    select extract(hour from v.at at time zone gym.timezone)::int as h, count(*) as n
    from private.visits_between(gym.id, b, (today - 28)::timestamp at time zone gym.timezone, today::timestamp at time zone gym.timezone) v
    where extract(isodow from v.at at time zone gym.timezone) = extract(isodow from today)
    group by 1
  ) x on x.h = h.h;
  return jsonb_build_object(
    'now', (select count(*) from private.visits_between(gym.id, b, now() - interval '90 minutes', now() + interval '1 minute')),
    'hours', to_jsonb(hours),
    'hour', extract(hour from local)::int,
    'on', gym.show_busy);
end $$;

revoke execute on function private.visits_between(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.set_show_busy(boolean) from public, anon;
revoke execute on function public.gym_busy(uuid) from public, anon;
grant execute on function public.set_show_busy(boolean) to authenticated;
grant execute on function public.gym_busy(uuid) to authenticated;
