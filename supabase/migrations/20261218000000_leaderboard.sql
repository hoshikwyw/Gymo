-- Monthly attendance leaderboard: gym visits this calendar month (in the gym's time zone) for
-- every member of the caller's gym with at least one visit. Members can only read their own
-- check-ins, so this runs as definer and returns names and counts only, never times or phones.
create function public.gym_leaderboard()
returns table (member_id uuid, name text, visits integer, rank integer)
language sql stable security definer set search_path = '' as $$
  with g as (
    select id, timezone from public.gyms where id = private.my_gym_id()
  ),
  month_visits as (
    select c.member_id, count(*)::integer as visits
    from public.check_ins c
    join g on g.id = c.gym_id
    where date_trunc('month', c.at at time zone g.timezone) = date_trunc('month', now() at time zone g.timezone)
    group by c.member_id
  )
  select p.id, p.name, mv.visits, (rank() over (order by mv.visits desc))::integer
  from month_visits mv
  join public.profiles p on p.id = mv.member_id and p.role = 'member'
  order by mv.visits desc, p.name
$$;

revoke execute on function public.gym_leaderboard() from public, anon;
grant execute on function public.gym_leaderboard() to authenticated;
