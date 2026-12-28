-- Locker rental: the owner adds lockers and sets the monthly price; the front desk rents a free locker
-- to a member (a payment with locker_months, no membership time), extends it, takes it back. A taken
-- locker cannot go to someone else; members see only their own rentals.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member),
-- -09 Ma Hnin (front desk); profiles 20000000-…-02 Ma Thiri, -03 Ko Htet, -09 Ma Hnin.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Yangon')::date $$;
create function pg_temp.locker(n text) returns uuid language sql as $$
  select id from public.lockers where gym_id = '10000000-0000-4000-8000-000000000001' and number = n and active
$$;
create temp table kept (k text, v text);
create temp table before_end (e timestamptz);
insert into before_end select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000002';
grant all on kept, before_end to public;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

-- ---------------------------------------------------------------- the owner's lockers
select pg_temp.as_user('09');
select throws_ok($$select public.add_lockers(array['T1'])$$, 'P0001', 'errors.notAllowed', 'the desk cannot add lockers');
select throws_ok($$select public.set_locker_price(5000)$$, 'P0001', 'errors.notAllowed', 'the desk cannot set the price');
select pg_temp.as_user('01');
select results_eq($$select public.add_lockers(array['T1', ' T2 ', 'T3'])$$, array[3], 'the owner adds three lockers');
select throws_ok($$select public.add_lockers(array['t1'])$$, 'P0001', 'errors.lockerExists', 'the same number twice is refused (any case)');
select throws_ok($$select public.add_lockers(array['ABCDEFGHIJK'])$$, 'P0001', 'errors.invalidInput', 'at most 10 characters');
select results_eq($$select count(*)::int from public.lockers where number = 'T2'$$, array[1], 'numbers are trimmed');
select throws_ok($$select public.set_locker_price(-1)$$, 'P0001', 'errors.invalidInput', 'no negative price');
select results_eq($$select locker_price from public.set_locker_price(5000)$$, array[5000], 'the owner sets 5,000 a month');

-- ---------------------------------------------------------------- renting
select pg_temp.as_user('09');
select throws_ok($$select public.rent_locker(pg_temp.locker('T1'), '20000000-0000-4000-8000-000000000002', 13, 5000, 'cash')$$,
  'P0001', 'errors.invalidInput', 'at most 12 months');
select results_eq($$select (until - from_date + 1 between 28 and 31) || ' ' || (from_date = pg_temp.today())
  from public.rent_locker(pg_temp.locker('T1'), '20000000-0000-4000-8000-000000000002', 1, 5000, 'cash',
  request_id => '40000000-0000-4000-8000-0000000000a1')$$, array['true true'], 'the desk rents T1 to Ma Thiri for a month, from today');
select results_eq($$select x.amount || ' ' || x.locker_months || ' ' || (x.months is null) || ' ' || (x.branch_id = l.branch_id)
  from public.locker_rentals r join public.payments x on x.id = r.payment_id join public.lockers l on l.id = r.locker_id
  where r.request_id = '40000000-0000-4000-8000-0000000000a1'$$, array['5000 1 true true'], 'it is a locker payment at the locker''s branch');
select results_eq($$select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000002'$$,
  $$select e from before_end$$, 'renting a locker adds no membership time');
select results_eq($$select count(*)::int from (select public.rent_locker(pg_temp.locker('T1'), '20000000-0000-4000-8000-000000000002', 1, 5000, 'cash',
  request_id => '40000000-0000-4000-8000-0000000000a1')) s$$, array[1], 'sent again offline (same request)');
select results_eq($$select count(*)::int from public.locker_rentals where member_id = '20000000-0000-4000-8000-000000000002'$$,
  array[1], '... it is recorded once');
select throws_ok($$select public.rent_locker(pg_temp.locker('T1'), '20000000-0000-4000-8000-000000000003', 1, 5000, 'cash')$$,
  'P0001', 'errors.lockerTaken', 'a taken locker cannot go to someone else');
insert into kept select 'until', until::text from public.locker_rentals where request_id = '40000000-0000-4000-8000-0000000000a1';
select results_eq($$select (from_date = (select v::date + 1 from kept where k = 'until'))::text
  from public.rent_locker(pg_temp.locker('T1'), '20000000-0000-4000-8000-000000000002', 2, 10000, 'kbzpay', 'TX-LOCK-1')$$,
  array['true'], 'extending starts the day after it ends');

-- ---------------------------------------------------------------- who sees it
select pg_temp.as_user('02');
select results_eq($$select count(*)::int from public.locker_rentals$$, array[2], 'Ma Thiri sees her own two rentals');
select results_eq($$select count(*)::int from public.lockers where number in ('T1', 'T2', 'T3')$$, array[3], 'members see the lockers');
select throws_ok($$select public.rent_locker(pg_temp.locker('T2'), '20000000-0000-4000-8000-000000000002', 1, 5000, 'cash')$$,
  'P0001', null, 'members cannot rent lockers themselves');

-- ---------------------------------------------------------------- taking it away
select pg_temp.as_user('01');
select throws_ok($$select public.remove_locker(pg_temp.locker('T1'))$$, 'P0001', 'errors.lockerTaken', 'a rented locker cannot be removed');
select pg_temp.as_user('09');
select results_eq($$select count(*)::int from public.end_locker_rental((select id from public.locker_rentals
  where request_id = '40000000-0000-4000-8000-0000000000a1')) where ended_at is not null$$, array[1], 'the desk takes T1 back');
select results_eq($$select count(*)::int from public.locker_rentals where member_id = '20000000-0000-4000-8000-000000000002' and ended_at is null$$,
  array[0], '... and the extension ends with it');
select pg_temp.as_user('01');
select lives_ok($$select public.remove_locker(pg_temp.locker('T1')); select public.remove_locker(pg_temp.locker('T3'))$$,
  'the owner removes T1 and T3');
select results_eq($$select string_agg(number || ':' || active, ',' order by number) from public.lockers where number in ('T1', 'T2', 'T3')$$,
  array['T1:false,T2:true'], 'T1 (rented before) is kept off; T3 (never rented) is gone');

select * from finish();
rollback;
