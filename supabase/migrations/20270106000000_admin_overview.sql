-- Gymo admin dashboard: the money Gymo confirmed in each of the last 12 months, in Myanmar time.
-- Summed here, not in the app, so the chart stays right however many payments there are.
create function public.admin_income_by_month()
returns table (month date, amount bigint, payments integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_gymo_admin() then raise exception 'errors.notAllowed'; end if;
  return query
  select m.month::date, coalesce(sum(s.amount), 0)::bigint, count(s.id)::integer
    from generate_series(
           date_trunc('month', now() at time zone 'Asia/Yangon') - interval '11 months',
           date_trunc('month', now() at time zone 'Asia/Yangon'),
           interval '1 month') as m(month)
    left join public.subscription_payments s
      on s.status = 'approved'
     and date_trunc('month', s.decided_at at time zone 'Asia/Yangon') = m.month
   group by m.month
   order by m.month;
end $$;

revoke execute on function public.admin_income_by_month() from public, anon;
grant execute on function public.admin_income_by_month() to authenticated;
