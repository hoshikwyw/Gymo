-- The attendance leaderboard: members ranked by the days they came to the gym this week, this month or
-- this year (days, not check-ins: a day counts once). A member can keep themselves off the board.

alter table public.profiles add column hide_from_leaderboard boolean not null default false;

drop function public.gym_leaderboard();
/**
 * Members of my gym by the days they came in `period` ('week' from Monday, 'month' or 'year', in the
 * gym's time zone), most first; ties share a rank. Members who hide themselves are left out.
 * `visits` is the number of days.
 */
create function public.gym_leaderboard(period text default 'month')
returns table (member_id uuid, name text, visits integer, rank integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  since timestamp;
begin
  if gym_leaderboard.period is null or gym_leaderboard.period not in ('week', 'month', 'year') then
    raise exception 'errors.invalidInput';
  end if;
  select * into g from public.gyms where id = private.my_gym_id();
  if not found then return; end if;
  since := date_trunc(gym_leaderboard.period, now() at time zone g.timezone);
  return query
    with days as (
      select c.member_id, count(distinct (c.at at time zone g.timezone)::date)::integer as days
      from public.check_ins c
      where c.gym_id = g.id and c.member_id is not null and (c.at at time zone g.timezone) >= since
      group by c.member_id
    )
    select p.id, p.name, d.days, (rank() over (order by d.days desc))::integer
    from days d
    join public.profiles p on p.id = d.member_id and p.role = 'member' and not p.hide_from_leaderboard
    order by d.days desc, p.name;
end $$;

revoke execute on function public.gym_leaderboard(text) from public, anon;
grant execute on function public.gym_leaderboard(text) to authenticated;
