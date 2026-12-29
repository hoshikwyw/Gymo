-- Equipment and repairs: the owner lists machines; the front desk marks one out of order and members see
-- it; a repair puts it back in order and a service sets its last service day; only the owner enters a
-- cost, saved as a repairs expense; members and the desk never see repairs or their costs.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member),
-- -09 Ma Hnin (front desk).
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.machine(n text) returns uuid language sql as $$
  select id from public.equipment where gym_id = '10000000-0000-4000-8000-000000000001' and name = n
$$;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

-- ---------------------------------------------------------------- the owner's list
select pg_temp.as_user('09');
select throws_ok($$select public.save_equipment(null, 'Treadmill 1')$$, 'P0001', 'errors.notAllowed', 'the desk cannot add machines');
select pg_temp.as_user('01');
select throws_ok($$select public.save_equipment(null, ' ')$$, 'P0001', 'errors.invalidInput', 'a machine needs a name');
select throws_ok($$select public.save_equipment(null, 'Bike', service_months => 30)$$, 'P0001', 'errors.invalidInput', 'a service is every 1 to 24 months');
select results_eq($$select name || ' ' || area || ' ' || service_months || ' ' || (last_service is not null)
  from public.save_equipment(null, ' Treadmill 1 ', ' Cardio ', 3)$$, array['Treadmill 1 Cardio 3 true'],
  'the owner adds Treadmill 1 in Cardio, serviced every 3 months (from today)');
select results_eq($$select (last_service is null)::text from public.save_equipment(null, 'Leg press', 'Weights')$$, array['true'],
  'a machine with no service schedule has no service day');
select results_eq($$select area from public.save_equipment(pg_temp.machine('Leg press'), 'Leg press', 'Legs')$$, array['Legs'],
  'the owner changes its area');

-- ---------------------------------------------------------------- out of order
select pg_temp.as_user('02');
select throws_ok($$select public.report_broken(pg_temp.machine('Treadmill 1'), 'Belt slips')$$, 'P0001', 'errors.notAllowed',
  'members cannot mark a machine out of order');
select pg_temp.as_user('09');
select throws_ok($$select public.log_repair(pg_temp.machine('Treadmill 1'), 'repair')$$, 'P0001', 'errors.notBroken',
  'a machine that works cannot be repaired');
select results_eq($$select (broken_at is not null) || ' ' || broken_note from public.report_broken(pg_temp.machine('Treadmill 1'), ' Belt slips ')$$,
  array['true Belt slips'], 'the desk marks Treadmill 1 out of order: belt slips');
select pg_temp.as_user('02');
select results_eq($$select name from public.equipment where broken_at is not null$$, array['Treadmill 1'], 'members see it is out of order');

-- ---------------------------------------------------------------- repairs
select pg_temp.as_user('09');
select throws_ok($$select public.log_repair(pg_temp.machine('Treadmill 1'), 'repair', 50000)$$, 'P0001', 'errors.notAllowed',
  'the desk cannot enter a cost');
select pg_temp.as_user('01');
select results_eq($$select (broken_at is null) || ' ' || (fixed_at is not null)
  from public.log_repair(pg_temp.machine('Treadmill 1'), 'repair', 50000, 'New belt')$$, array['true true'],
  'the owner logs the repair: 50,000 Ks, a new belt; it works again');
select results_eq($$select r.cost || ' ' || r.problem || ' ' || x.category || ' ' || x.amount || ' ' || x.note
  from public.equipment_repairs r join public.expenses x on x.id = r.expense_id where r.equipment_id = pg_temp.machine('Treadmill 1')$$,
  array['50000 Belt slips repairs 50000 Treadmill 1: New belt'], 'the repair keeps the problem and is a repairs expense');
select pg_temp.as_user('09');
select lives_ok($$select public.report_broken(pg_temp.machine('Leg press'), 'Seat loose')$$, 'the desk marks the leg press out of order');
select results_eq($$select (broken_at is null)::text from public.log_repair(pg_temp.machine('Leg press'), 'repair', 0, 'Tightened')$$,
  array['true'], 'the desk logs a repair with no cost: it works again');
select pg_temp.as_user('01');
select results_eq($$select count(*)::int from public.expenses where note like 'Leg press%'$$, array[0], 'no cost, no expense');
select pg_temp.as_user('09');
select results_eq($$select count(*)::int from public.equipment_repairs$$, array[0], 'the desk does not read repairs');

-- ---------------------------------------------------------------- services
select throws_ok($$update public.equipment set last_service = current_date where name = 'Treadmill 1'$$, '42501', null,
  'nobody changes a machine directly');
select results_eq($$select (last_service = (now() at time zone 'Asia/Yangon')::date)::text
  from public.log_repair(pg_temp.machine('Treadmill 1'), 'service', 0, 'Oiled')$$, array['true'], 'the desk logs a service: serviced today');

-- ---------------------------------------------------------------- taking away
select pg_temp.as_user('01');
select lives_ok($$select public.save_equipment(null, 'Old bike'); select public.remove_equipment(pg_temp.machine('Old bike'))$$,
  'the owner removes a machine never repaired');
select lives_ok($$select public.remove_equipment(pg_temp.machine('Treadmill 1'))$$, 'the owner removes Treadmill 1');
select results_eq($$select string_agg(name || ':' || active, ',' order by name) from public.equipment where name in ('Old bike', 'Treadmill 1')$$,
  array['Treadmill 1:false'], 'Treadmill 1 (repaired before) is kept off; the old bike is gone');

select * from finish();
rollback;
