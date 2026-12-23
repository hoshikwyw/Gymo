-- Class attendance and reminder tests: the front desk marks who came, a check-in marks it by itself,
-- "starts soon" pushes go once and only for bookings made in time, and the owner's class report.
-- Run with `npm run db:test`. Everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri,
-- -03 Ko Htet, -09 Ma Hnin (front desk); profiles 20000000-… alike, plus -05 Su Myat, -06 Nay Lin.
create temporary table ids (k text primary key, v uuid, d date);
grant all on ids to public;
-- Two classes that started 10 minutes ago, one in 2 hours and one in 40 minutes, all today (gym time).
do $$
declare
  g uuid := '10000000-0000-4000-8000-000000000001';
  local timestamp := now() at time zone (select timezone from public.gyms where id = g);
  r record;
  cid uuid;
begin
  for r in select * from (values
    ('started', greatest(local - interval '10 minutes', local::date::timestamp)),
    ('started2', greatest(local - interval '10 minutes', local::date::timestamp)),
    ('later', least(local + interval '2 hours', local::date + time '23:30')),
    ('soon', least(local + interval '40 minutes', local::date + time '23:59'))) v(k, at) loop
    insert into public.gym_classes (gym_id, weekday, starts_at, minutes, name, coach, spots)
    values (g, extract(isodow from local), r.at::time, 10, 'Test ' || r.k, '', 10) returning id into cid;
    insert into ids values (r.k, cid, local::date);
  end loop;
end $$;
create function pg_temp.c(k text) returns uuid language sql as $$ select v from ids where ids.k = c.k $$;
create function pg_temp.d() returns date language sql as $$ select d from ids limit 1 $$;
grant execute on all functions in schema pg_temp to public;

insert into public.class_bookings (gym_id, class_id, class_date, member_id, waiting, created_at)
select '10000000-0000-4000-8000-000000000001', pg_temp.c(k), pg_temp.d(), ('20000000-0000-4000-8000-0000000000' || m)::uuid, w, now() - interval '3 hours'
from (values ('started', '02', false), ('started', '03', false), ('started', '05', false), ('started', '06', true),
             ('started2', '03', false), ('later', '02', false), ('soon', '02', false), ('soon', '06', true)) v(k, m, w);
-- Ko Htet booked the "soon" class just now: too late for a reminder.
insert into public.class_bookings (gym_id, class_id, class_date, member_id)
values ('10000000-0000-4000-8000-000000000001', pg_temp.c('soon'), pg_temp.d(), '20000000-0000-4000-8000-000000000003');
insert into public.push_devices (token, profile_id, platform, lang) values
  ('thiri-phone-token-00000000000', '20000000-0000-4000-8000-000000000002', 'android', 'en'),
  ('htet-phone-token-000000000000', '20000000-0000-4000-8000-000000000003', 'android', 'en'),
  ('naylin-phone-token-0000000000', '20000000-0000-4000-8000-000000000006', 'android', 'en');

-- ---------------------------------------------------------------- the front desk marks
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select results_eq($$select attended from public.mark_attendance(pg_temp.c('started'), pg_temp.d(), '20000000-0000-4000-8000-000000000002', true)$$,
  array[true], 'the front desk marks a member as came');
select results_eq($$select attended from public.mark_attendance(pg_temp.c('started'), pg_temp.d(), '20000000-0000-4000-8000-000000000003', false)$$,
  array[false], 'and another as missed');
select lives_ok($$select public.mark_attendance(pg_temp.c('started2'), pg_temp.d(), '20000000-0000-4000-8000-000000000003', null)$$,
  'a mark can be taken back');
select lives_ok($$select public.mark_attendance(pg_temp.c('started2'), pg_temp.d(), '20000000-0000-4000-8000-000000000003', false)$$,
  'and set again');
select throws_ok($$select public.mark_attendance(pg_temp.c('started'), pg_temp.d(), '20000000-0000-4000-8000-000000000006', true)$$,
  'P0001', 'errors.notFound', 'people still on the waiting list are not marked');
select throws_ok($$select public.mark_attendance(pg_temp.c('later'), pg_temp.d(), '20000000-0000-4000-8000-000000000002', true)$$,
  'P0001', 'errors.classNotStarted', 'not before half an hour before the class');
select throws_ok($$select public.mark_attendance(pg_temp.c('later'), pg_temp.d() + 7, '20000000-0000-4000-8000-000000000002', true)$$,
  'P0001', 'errors.invalidInput', 'not for a day still to come');
-- Su Myat comes to the desk: checking her in marks the class too.
select lives_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000005')$$, 'the front desk checks a booked member in');
reset role;
select results_eq($$select attended from public.class_bookings where member_id = '20000000-0000-4000-8000-000000000005'$$, array[true],
  'checking in around the class time marks it as came');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok($$select public.mark_attendance(pg_temp.c('started'), pg_temp.d(), '20000000-0000-4000-8000-000000000002', true)$$,
  'P0001', 'errors.notAllowed', 'members cannot mark themselves');
reset role;

-- ---------------------------------------------------------------- reminders
select results_eq($$select private.queue_class_reminders()$$, array[1], 'one "starts soon" push is due');
select results_eq($$select p.name || ' ' || (q.data->>'name') || ' ' || (q.data->>'path') from private.push_queue q
  join public.profiles p on p.id = q.profile_id where q.kind = 'classSoon'$$,
  array['Ma Thiri Test soon /member/today'], 'it goes to the member booked in time, not to late bookers or people waiting');
select results_eq($$select private.queue_class_reminders()$$, array[0], 'and only once');

-- ---------------------------------------------------------------- the owner's report
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq($$select x->>'booked' || ' booked, ' || (x->>'came') || ' came, ' || (x->>'missed') || ' missed'
  from jsonb_array_elements(public.class_report(pg_temp.d())->'classes') x where x->>'name' = 'Test started'$$,
  array['3 booked, 2 came, 1 missed'], 'the report counts each class''s bookings, show-ups and no-shows');
select results_eq($$select (x->>'name') || ' missed ' || (x->>'missed') from jsonb_array_elements(public.class_report(pg_temp.d())->'missers') x$$,
  array['Ko Htet missed 2'], 'and lists members who often miss');
select is_empty($$select 1 from jsonb_array_elements(public.class_report(pg_temp.d())->'classes') x where x->>'name' like 'Test so%' and (x->>'booked')::int > 3$$,
  'people waiting are not counted as booked');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok($$select public.class_report(current_date)$$, 'P0001', 'errors.notAllowed', 'the report is the owner''s');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq($$select count(*)::int from public.class_bookings where attended = false$$, array[2],
  'members see their own marks');
reset role;

select * from finish();
rollback;
