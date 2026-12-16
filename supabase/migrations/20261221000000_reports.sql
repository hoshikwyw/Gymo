-- Owner reports: income, members and visits for one month, added up on the server in the
-- gym's time zone (the app only ever downloads the latest 1000 check-ins).

-- Removing a member must not rewrite history: past payments and visits stay in the totals,
-- they just no longer point at a person. (They used to be deleted with the member.)
alter table public.payments alter column member_id drop not null;
alter table public.payments drop constraint payments_member_id_fkey;
alter table public.payments add constraint payments_member_id_fkey
  foreign key (member_id) references public.profiles on delete set null;

alter table public.check_ins alter column member_id drop not null;
alter table public.check_ins drop constraint check_ins_member_id_fkey;
alter table public.check_ins add constraint check_ins_member_id_fkey
  foreign key (member_id) references public.profiles on delete set null;

-- One month's report, for the owner. `month` is any day in that month.
--   income, income_prev   paid in this month and the month before (MMK)
--   payments              number of payments this month
--   by_method             [{method, amount, count}], biggest first
--   new_members           members added this month
--   visits, visitors      check-ins this month, and how many different people
--   by_day                visits per day of the month (index 0 = the 1st)
--   by_hour               visits per hour of the day, 0-23
create function public.gym_report(month date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  m_start date := date_trunc('month', gym_report.month)::date;
  m_end date := (date_trunc('month', gym_report.month) + interval '1 month')::date;
  p_start date := (date_trunc('month', gym_report.month) - interval '1 month')::date;
  t_start timestamptz;
  t_end timestamptz;
  t_prev timestamptz;
  result jsonb;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if gym_report.month is null then raise exception 'errors.invalidInput'; end if;
  -- Month edges in the gym's local time.
  t_start := m_start::timestamp at time zone g.timezone;
  t_end := m_end::timestamp at time zone g.timezone;
  t_prev := p_start::timestamp at time zone g.timezone;

  with pay as (
    select amount, method, paid_at from public.payments
    where gym_id = g.id and paid_at >= t_prev and paid_at < t_end
  ),
  ci as (
    select member_id, at at time zone g.timezone as local_at from public.check_ins
    where gym_id = g.id and at >= t_start and at < t_end
  )
  select jsonb_build_object(
    'income', coalesce((select sum(amount) from pay where paid_at >= t_start), 0),
    'income_prev', coalesce((select sum(amount) from pay where paid_at < t_start), 0),
    'payments', (select count(*) from pay where paid_at >= t_start),
    'by_method', coalesce((
      select jsonb_agg(jsonb_build_object('method', method, 'amount', total, 'count', n) order by total desc, method)
      from (select method, sum(amount) as total, count(*) as n from pay where paid_at >= t_start group by method) x
    ), '[]'::jsonb),
    'new_members', (
      select count(*) from public.profiles
      where gym_id = g.id and role = 'member' and created_at >= t_start and created_at < t_end
    ),
    'visits', (select count(*) from ci),
    'visitors', (select count(distinct member_id) from ci where member_id is not null),
    'by_day', (
      select jsonb_agg(coalesce(v.n, 0) order by d)
      from generate_series(m_start, m_end - 1, interval '1 day') as d
      left join (select local_at::date as day, count(*) as n from ci group by 1) v on v.day = d::date
    ),
    'by_hour', (
      select jsonb_agg(coalesce(v.n, 0) order by h)
      from generate_series(0, 23) as h
      left join (select extract(hour from local_at)::int as hour, count(*) as n from ci group by 1) v on v.hour = h
    )
  ) into result;
  return result;
end $$;

revoke execute on function public.gym_report(date) from public, anon;
grant execute on function public.gym_report(date) to authenticated;
