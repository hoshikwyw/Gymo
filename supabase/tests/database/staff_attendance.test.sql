-- Staff attendance and salary: the owner sets a salary and shift start; staff clock in with the check-in
-- code (late after the shift start), cannot clock in twice, and clock out; a shift forgotten on an
-- earlier day is closed without hours; the owner sees the month and pays the salary into expenses, once.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Ids from seed.sql: gym 10000000-…-01 (check-in code BAHAN234); accounts 30000000-…-01 Ko Zaw (owner),
-- -02 Ma Thiri (member), -09 Ma Hnin (front desk); profiles 20000000-… alike.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on all functions in schema pg_temp to public;

set local role authenticated;

-- ---------------------------------------------------------------- pay and shift start
select pg_temp.as_user('09');
select throws_ok($$select public.set_staff_pay('20000000-0000-4000-8000-000000000009', 400000, '06:00')$$, 'P0001', 'errors.notAllowed',
  'staff cannot set their own salary');
select pg_temp.as_user('01');
select throws_ok($$select public.set_staff_pay('20000000-0000-4000-8000-000000000002', 400000, '06:00')$$, 'P0001', 'errors.notAllowed',
  'only staff have a salary here');
-- A shift that started a minute ago, in the gym's time: clocking in now is late.
select results_eq($$select salary from public.set_staff_pay('20000000-0000-4000-8000-000000000009', 400000,
  ((now() at time zone 'Asia/Yangon') - interval '61 minutes')::time)$$, array[400000], 'the owner sets Ma Hnin''s salary and shift start');

-- ---------------------------------------------------------------- clocking in and out
select pg_temp.as_user('02');
select throws_ok($$select public.clock_in('BAHAN234')$$, 'P0001', 'errors.notAllowed', 'members cannot clock in');
select pg_temp.as_user('09');
select throws_ok($$select public.clock_in('WRONG123')$$, 'P0001', 'errors.wrongCheckInCode', 'a wrong code is refused');
select results_eq($$select late_minutes between 60 and 62 from public.clock_in('bahan 234')$$, array[true],
  'Ma Hnin clocks in an hour late');
select throws_ok($$select public.clock_in('BAHAN234')$$, 'P0001', 'errors.alreadyClockedIn', 'not twice');
select results_eq($$select clock_out is not null from public.clock_out()$$, array[true], 'she clocks out');
select throws_ok($$select public.clock_out()$$, 'P0001', 'errors.notClockedIn', 'and cannot clock out again');
select results_eq($$select late_minutes from public.clock_in('BAHAN234')$$, array[0], 'coming back the same day is not late again');
select results_eq($$select count(*)::int from public.staff_shifts$$, array[2], 'she sees her own shifts');

-- A shift left open yesterday is closed without hours by the next clock-in.
reset role;
update public.staff_shifts set clock_in = clock_in - interval '1 day' where clock_out is null;
set local role authenticated;
select lives_ok($$select public.clock_in('BAHAN234')$$, 'the next day she clocks in again');
select results_eq($$select count(*)::int from public.staff_shifts where forgot$$, array[1], 'yesterday''s open shift was closed as forgotten');

select pg_temp.as_user('02');
select results_eq($$select count(*)::int from public.staff_shifts$$, array[0], 'members see no shifts');

-- ---------------------------------------------------------------- the owner's month and salary
select pg_temp.as_user('01');
select results_eq($$select (e ->> 'late_days') || ' ' || (e ->> 'salary') || ' ' || (e ->> 'on_shift') || ' ' || coalesce(e ->> 'paid', 'unpaid')
  from jsonb_array_elements(public.staff_month(current_date)) e where e ->> 'name' = 'Ma Hnin'$$,
  array['1 400000 true unpaid'], 'the owner sees one late day, the salary, that she is at work and not paid yet');
select results_eq($$select amount from public.pay_salary('20000000-0000-4000-8000-000000000009', current_date, 400000)$$, array[400000],
  'the owner pays the month''s salary');
select results_eq($$select category || ' ' || amount || ' ' || note from public.expenses where note like 'Ma Hnin%'$$,
  array['salary 400000 Ma Hnin · ' || to_char(current_date, 'YYYY-MM')], 'it is added to expenses as a salary');
select throws_ok($$select public.pay_salary('20000000-0000-4000-8000-000000000009', current_date, 400000)$$, 'P0001', 'errors.salaryPaid',
  'a month is paid once');
select pg_temp.as_user('09');
select throws_ok($$select public.staff_month(current_date)$$, 'P0001', 'errors.notAllowed', 'the month is for the owner');
select results_eq($$select count(*)::int from public.salary_payments$$, array[1], 'she sees her own salary payment');

select * from finish();
rollback;
