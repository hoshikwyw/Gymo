-- Row level security and server function tests. Run with `npm run db:test`.
-- Each block signs in as one person (by setting the JWT claims) and checks what
-- they can and cannot do. Everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(328);

-- Ids from seed.sql
--   gym       10000000-…-01  Power House Gym (code POWER1)
--   accounts  30000000-…-01 Ko Zaw (owner), -02 Ma Thiri, -03 Ko Htet, -04 Aung Paing (expired)
--   check-in code BAHAN234
--   profiles  20000000-…-01 Ko Zaw, -02 Ma Thiri, -04 Aung Paing, -05 Su Myat (no account yet)
--   staff     30000000-…-09 / 20000000-…-09 Ma Hnin (front desk)

-- Fresh accounts that do not belong to a gym yet.
insert into auth.users (id, aud, role, email) values
  ('30000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', '959960777888@phone.gymo.app'),
  ('30000000-0000-4000-8000-0000000000a2', 'authenticated', 'authenticated', '959777666555@phone.gymo.app'),
  ('30000000-0000-4000-8000-0000000000a3', 'authenticated', 'authenticated', '959999888777@phone.gymo.app'),
  ('30000000-0000-4000-8000-0000000000a4', 'authenticated', 'authenticated', '959333222111@phone.gymo.app');

-- Ma Thiri has checked in today (the seed's check-in may be from an earlier day).
insert into public.check_ins (gym_id, member_id)
  values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002');

-- Photo files: one of Ma Thiri's private progress photos and one of her food photos.
insert into storage.objects (bucket_id, name) values
  ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002/private/70000000-0000-4000-8000-000000000001.jpg'),
  ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002/70000000-0000-4000-8000-000000000002.jpg');

-- ---------------------------------------------------------------- signed out
set local role anon;
select results_eq(
  $$select name from public.gym_by_code(' power1 ')$$, array['Power House Gym'],
  'anyone can look up a gym name by join code');
select is_empty($$select 1 from public.gyms$$, 'signed-out visitors cannot read gyms');
select is_empty($$select 1 from public.posts$$, 'signed-out visitors cannot read posts');
select throws_ok('select 1 from public.gym_classes', '42501', null, 'signed-out visitors cannot read the timetable');
select throws_ok($$select public.join_gym('POWER1', 'X', '09 1')$$, '42501', null,
  'signed-out visitors cannot join a gym');
select throws_ok('select * from public.gym_leaderboard()', '42501', null,
  'signed-out visitors cannot read the leaderboard');
select throws_ok('select * from public.member_activity()', '42501', null,
  'signed-out visitors cannot read member activity');
reset role;

-- ---------------------------------------------------------------- Ma Thiri (member)
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select results_eq('select count(*)::int from public.profiles', array[1], 'a member sees only their own profile');
select results_eq('select count(*)::int from public.list_gym_people()', array[9], 'a member sees everyone''s names');
select results_eq('select count(*)::int from public.payments', array[1], 'a member sees only their own payments');
select results_eq('select count(*)::int from public.body_logs', array[4], 'a member sees their own body logs');
select results_eq('select count(*)::int from public.plans', array[2], 'a member sees the gym''s plans');
select throws_ok(
  $$update public.profiles set membership_end = now() + interval '1 year' where id = '20000000-0000-4000-8000-000000000002'$$,
  'P0001', 'errors.notAllowed', 'a member cannot extend their own membership');
select throws_ok(
  $$update public.profiles set plan_id = null where id = '20000000-0000-4000-8000-000000000002'$$,
  'P0001', 'errors.notAllowed', 'a member cannot change their own plan');
select lives_ok(
  $$update public.profiles set goal = 'Lose 6 kg', height_cm = 159 where id = '20000000-0000-4000-8000-000000000002'$$,
  'a member can edit their goal and height');
select throws_ok(
  $$insert into public.exercises (gym_id, name, muscle) values ('10000000-0000-4000-8000-000000000001', 'Hack', 'legs')$$,
  '42501', null, 'a member cannot add exercises');
select throws_ok($$select public.check_in('BAHAN234')$$, 'P0001', 'errors.alreadyCheckedIn', 'a member checks in only once a day');
select throws_ok('select public.gym_report(current_date)', 'P0001', 'errors.notAllowed', 'a member cannot open reports');
select throws_ok('select * from public.member_activity()', 'P0001', 'errors.notAllowed', 'a member cannot read other members'' activity');
select throws_ok($$select public.pause_membership('20000000-0000-4000-8000-000000000002', 7)$$, 'P0001', 'errors.notAllowed', 'a member cannot pause a membership');
select throws_ok($$update public.profiles set paused_until = current_date + 30 where id = '20000000-0000-4000-8000-000000000002'$$, 'P0001', 'errors.notAllowed',
  'a member cannot pause themselves by editing their profile');
select is_empty('select 1 from public.membership_pauses', 'a member sees only their own pauses (Ma Thiri has none)');
select throws_ok($$select public.check_in('WRONG234')$$, 'P0001', 'errors.wrongCheckInCode', 'a wrong check-in code is refused');
select is_empty('select 1 from public.gym_checkin_codes', 'a member cannot read the check-in code');
select results_eq('select count(*)::int from public.gym_classes', array[10], 'a member sees the class timetable');
select ok((select jsonb_array_length(hours) = 7 from public.gyms), 'a member sees the opening hours');
select throws_ok($$insert into public.gym_classes (weekday, starts_at, minutes, name) values (1, '07:00', 60, 'Mine')$$,
  '42501', null, 'a member cannot add classes');
select is_empty($$delete from public.gym_classes returning 1$$, 'a member cannot delete classes');
select is_empty($$update public.gyms set hours = null returning 1$$, 'a member cannot change the opening hours');
select throws_ok('select public.rotate_checkin_code()', 'P0001', 'errors.notAllowed', 'a member cannot change the check-in code');
select throws_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000003')$$, 'P0001', 'errors.notAllowed',
  'a member cannot check someone else in');
select results_eq(
  $$select visits from public.gym_leaderboard() where member_id = '20000000-0000-4000-8000-000000000002'$$,
  $$select count(distinct (at at time zone 'Asia/Yangon')::date)::int from public.check_ins
    where date_trunc('month', at at time zone 'Asia/Yangon') = date_trunc('month', now() at time zone 'Asia/Yangon')$$,
  'the leaderboard counts the days a member came this month');
select ok((select count(*) >= 2 from public.gym_leaderboard()),
  'a member sees other members on the leaderboard, though not their check-ins');
select is_empty($$select 1 from public.gym_leaderboard() where member_id = '20000000-0000-4000-8000-000000000001'$$,
  'the owner is not on the leaderboard');
select results_eq(
  $$select plan_day from public.finish_workout(array['40000000-0000-4000-8000-000000000001'])$$, array[2],
  'finishing a workout moves to the next plan day');
select results_eq('select count(*)::int from public.workout_logs', array[10], 'the finished workout is logged (after 9 demo workouts)');
select results_eq(
  $$select plan_day from public.finish_workout(array['40000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002'], '{"40000000-0000-4000-8000-000000000001": 37.46, "40000000-0000-4000-8000-000000000002": 25}')$$, array[0],
  'a workout can be finished with the weights lifted');
select results_eq($$select weights from public.workout_logs where done_at = now() and weights <> '{}'$$,
  array['{"40000000-0000-4000-8000-000000000001": 37.5, "40000000-0000-4000-8000-000000000002": 25}'::jsonb], 'the weights are stored, to one decimal place');
select throws_ok($$select public.finish_workout(array['40000000-0000-4000-8000-000000000001'], '{"40000000-0000-4000-8000-000000000002": 25}')$$, 'P0001', 'errors.invalidInput',
  'a weight for an exercise that was not done is refused');
select throws_ok($$select public.finish_workout(array['40000000-0000-4000-8000-000000000001'], '{"40000000-0000-4000-8000-000000000001": 900}')$$, 'P0001', 'errors.invalidInput',
  'an impossible weight is refused');
select throws_ok($$select public.finish_workout(array['40000000-0000-4000-8000-000000000001'], '{"40000000-0000-4000-8000-000000000001": "heavy"}')$$, 'P0001', 'errors.invalidInput',
  'a weight must be a number');
select throws_ok($$insert into public.workout_logs (gym_id, member_id, day_index, weights)
  values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', 0, '{"40000000-0000-4000-8000-000000000001": 500}')$$, '42501', null,
  'a member cannot write workout logs directly');
select lives_ok($$insert into public.posts (kind, text) values ('general', 'Leg day done')$$, 'a member can post');
select results_eq($$select public.toggle_like('60000000-0000-4000-8000-000000000003')$$, array[true], 'a member can like a post');
select results_eq($$select public.toggle_like('60000000-0000-4000-8000-000000000003')$$, array[false], 'liking again removes the like');
select lives_ok(
  $$insert into public.comments (post_id, text) values ('60000000-0000-4000-8000-000000000003', 'Let''s go!')$$,
  'a member can comment');
select results_eq(
  $$with d as (delete from public.posts where id = '60000000-0000-4000-8000-000000000003' returning 1) select count(*)::int from d$$,
  array[0], 'a member cannot delete someone else''s post');
select lives_ok(
  $$insert into public.food_logs (date, meal, name, kcal) values (current_date, 'lunch', 'Shan noodles', 550)$$,
  'a member can log food');
select throws_ok(
  $$select public.renew_membership('20000000-0000-4000-8000-000000000002', 12, 0, 'cash')$$,
  'P0001', 'errors.notAllowed', 'a member cannot record payments');
reset role;

-- ---------------------------------------------------------------- Ma Thiri's progress photos
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select lives_ok(
  $$insert into public.progress_photos (photo_path) values ('10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002/private/70000000-0000-4000-8000-000000000001.jpg')$$,
  'a member saves a progress photo in their private folder');
select throws_ok(
  $$insert into public.progress_photos (photo_path) values ('10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000003/private/x.jpg')$$,
  '42501', null, 'a member cannot file a photo under someone else''s folder');
select results_eq('select count(*)::int from public.progress_photos', array[1], 'a member sees their own progress photos');
select results_eq($$select count(*)::int from storage.objects where name like '%/private/%'$$, array[1],
  'a member can open their own private photo file');
reset role;

-- Ko Htet, another member of the same gym
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is_empty('select 1 from public.progress_photos', 'other members cannot see someone''s progress photos');
select is_empty($$select 1 from storage.objects where name like '%/private/%'$$,
  'other members cannot open someone''s private photo file');
select results_eq($$select count(*)::int from storage.objects where name like '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002/7%'$$, array[1],
  'other members can still open gym photos (food and posts)');
reset role;

-- ---------------------------------------------------------------- Aung Paing (expired)
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select throws_ok($$select public.check_in('BAHAN234')$$, 'P0001', 'errors.expired', 'an expired member cannot check in');
select throws_ok($$select public.finish_workout(array['40000000-0000-4000-8000-000000000001'])$$, 'P0001', 'errors.expired',
  'an expired member cannot log a workout');
select is_empty('select 1 from public.plans', 'an expired member cannot read the workout plans');
select throws_ok($$select private.training_refusal(p) from public.profiles p$$, '42501', null, 'the membership check itself is not callable');
reset role;
-- On the last day the membership still counts, even after the hour it was bought at.
update public.profiles set membership_end = (now() at time zone 'Asia/Yangon')::date::timestamp at time zone 'Asia/Yangon'
  where id = '20000000-0000-4000-8000-000000000004';
set local role authenticated;
select isnt_empty('select 1 from public.plans', 'a member can still read the plans on the last day');
select lives_ok($$select public.check_in('BAHAN234')$$, 'a member can still check in on the last day');
reset role;
delete from public.check_ins where member_id = '20000000-0000-4000-8000-000000000004' and at = now();
update public.profiles set membership_end = now() - interval '5 days' where id = '20000000-0000-4000-8000-000000000004';
set local role authenticated;
reset role;

-- ---------------------------------------------------------------- Ko Htet scans the QR
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select lives_ok($$select public.check_in(' bahan-234 ')$$, 'a member checks in with the code, typed loosely');
select results_eq(
  $$select count(*)::int from public.check_ins where (at at time zone 'Asia/Yangon')::date = (now() at time zone 'Asia/Yangon')::date$$,
  array[1], 'the check-in is recorded');
reset role;

-- ---------------------------------------------------------------- Ko Zaw (owner)
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq('select count(*)::int from public.profiles', array[9], 'the owner sees everyone in the gym, staff included');
select results_eq('select count(*)::int from public.payments', array[6], 'the owner sees every payment');
select is_empty('select 1 from public.food_logs', 'food logs stay private to the member');
select is_empty('select 1 from public.progress_photos', 'the owner cannot see members'' progress photos');
select is_empty($$select 1 from storage.objects where name like '%/private/%'$$,
  'the owner cannot open members'' private photo files');
select results_eq('select code from public.gym_checkin_codes', array['BAHAN234'], 'the owner reads the check-in code');
select lives_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000005')$$,
  'the owner checks in a member who has no app');
select throws_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000004')$$, 'P0001', 'errors.expired',
  'the owner cannot check in an expired member');
select throws_ok($$select public.pause_membership('20000000-0000-4000-8000-000000000004', 7)$$, 'P0001', 'errors.expired',
  'an expired membership cannot be paused');
select isnt(public.rotate_checkin_code(), 'BAHAN234', 'the owner can change the check-in code');
select ok(
  (select membership_end between now() + interval '27 days' and now() + interval '32 days'
   from public.renew_membership('20000000-0000-4000-8000-000000000004', 1, 50000, 'kbzpay')),
  'renewing an expired member counts from today');
select ok(
  (select membership_end > now() + interval '69 days'
   from public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 50000, 'cash')),
  'renewing an active member adds to their current end date');
select throws_ok(
  $$insert into public.profiles (gym_id, role, name, phone) values ('10000000-0000-4000-8000-000000000001', 'member', 'Dup', '09-250-111-222')$$,
  '23505', null, 'two members of a gym cannot share a phone number');
select lives_ok(
  $$insert into public.profiles (gym_id, role, name, phone) values ('10000000-0000-4000-8000-000000000001', 'member', 'Ko Min', '09 111 222 333')$$,
  'the owner adds a member');
select lives_ok(
  $$update public.profiles set plan_id = '50000000-0000-4000-8000-000000000002', plan_day = 0 where id = '20000000-0000-4000-8000-000000000005'$$,
  'the owner assigns a plan');
select throws_ok(
  $$delete from public.exercises where id = '40000000-0000-4000-8000-000000000001'$$,
  'P0001', 'errors.exerciseInUse', 'an exercise used in a plan cannot be deleted');
select lives_ok(
  $$insert into public.exercises (id, name, muscle) values ('40000000-0000-4000-8000-000000000099', 'Burpee', 'full')$$,
  'the owner adds an exercise');
select results_eq(
  $$with d as (delete from public.exercises where id = '40000000-0000-4000-8000-000000000099' returning 1) select count(*)::int from d$$,
  array[1], 'the owner deletes an unused exercise');
select results_eq(
  $$with d as (delete from public.posts where id = '60000000-0000-4000-8000-000000000002' returning 1) select count(*)::int from d$$,
  array[1], 'the owner can remove any post in the gym');
-- Password reset
select throws_ok($$select public.reset_member_password('20000000-0000-4000-8000-000000000005')$$, 'P0001', 'errors.noAppAccount',
  'a member without the app has no password to reset');
select throws_ok($$select public.reset_member_password('20000000-0000-4000-8000-000000000001')$$, 'P0001', 'errors.notAllowed',
  'the owner cannot reset an owner''s password this way');
create temp table reset_code on commit drop as select public.reset_member_password('20000000-0000-4000-8000-000000000002') as code;
select ok((select code ~ '^[0-9]{8}$' from reset_code), 'the owner gets an 8-digit one-time code');
select results_eq($$select must_change_password from public.profiles where id = '20000000-0000-4000-8000-000000000002'$$, array[true],
  'the member must choose a new password');
select throws_ok($$update public.profiles set must_change_password = false where id = '20000000-0000-4000-8000-000000000002'$$, 'P0001', 'errors.notAllowed',
  'the owner cannot clear the flag directly');

-- Timetable
select lives_ok($$insert into public.gym_classes (weekday, starts_at, minutes, name, coach) values (3, '19:00', 45, 'HIIT', 'Ko Zaw')$$,
  'the owner adds a class');
select throws_ok($$insert into public.gym_classes (weekday, starts_at, minutes, name) values (8, '19:00', 45, 'HIIT')$$,
  '23514', null, 'a class needs a real weekday');
select lives_ok($$update public.gyms set hours = '[{"open":"06:00","close":"22:00"},null,null,null,null,null,null]'$$,
  'the owner sets opening hours (closed days are null)');
select throws_ok($$update public.gyms set hours = '[{"open":"22:00","close":"06:00"},null,null,null,null,null,null]'$$,
  '23514', null, 'closing time must be after opening time');
select throws_ok($$update public.gyms set hours = '[{"open":"6am","close":"22:00"}]'$$,
  '23514', null, 'opening hours need 7 days of HH:MM times');

-- Membership pause
create temp table before_pause on commit drop as
  select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000002';
select results_eq(
  $$select paused_until - (now() at time zone 'Asia/Yangon')::date from public.pause_membership('20000000-0000-4000-8000-000000000002', 7, 'Thingyan trip')$$, array[6],
  'the owner pauses a membership for 7 days, today included');
select results_eq($$select membership_end - (select membership_end from before_pause) from public.profiles where id = '20000000-0000-4000-8000-000000000002'$$,
  array[interval '7 days'], 'pausing adds the days to the end date');
select throws_ok($$select public.pause_membership('20000000-0000-4000-8000-000000000002', 7)$$, 'P0001', 'errors.alreadyPaused', 'a paused membership cannot be paused again');
select throws_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000002')$$, 'P0001', 'errors.paused', 'a paused member cannot be checked in');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok($$select public.finish_workout(array['40000000-0000-4000-8000-000000000001'])$$, 'P0001', 'errors.paused',
  'a paused member cannot log a workout');
select is_empty('select 1 from public.plans', 'a paused member cannot read the workout plans');
select isnt_empty('select 1 from public.workout_logs', 'a paused member still sees their past workouts');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select isnt_empty('select 1 from public.plans', 'the owner always reads the plans');
select results_eq($$select resumed_on is null and reason = 'Thingyan trip' from public.membership_pauses where member_id = '20000000-0000-4000-8000-000000000002'$$,
  array[true], 'the pause is kept in the history');
select results_eq($$select paused_until is null from public.resume_membership('20000000-0000-4000-8000-000000000002')$$, array[true], 'the owner resumes it early');
select results_eq($$select membership_end = (select membership_end from before_pause) from public.profiles where id = '20000000-0000-4000-8000-000000000002'$$,
  array[true], 'resuming on the first day gives every day back');
select results_eq($$select resumed_on = (now() at time zone 'Asia/Yangon')::date from public.membership_pauses where member_id = '20000000-0000-4000-8000-000000000002'$$,
  array[true], 'the history notes the early resume');
select throws_ok($$select public.resume_membership('20000000-0000-4000-8000-000000000002')$$, 'P0001', 'errors.notPaused', 'only a paused membership can be resumed');
select throws_ok($$select public.pause_membership('20000000-0000-4000-8000-000000000002', 91)$$, 'P0001', 'errors.invalidInput', 'a pause is at most 90 days');
select throws_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000008')$$, 'P0001', 'errors.paused',
  'Ei Mon (paused in the demo data) cannot be checked in');
select throws_ok($$update public.profiles set paused_until = null where id = '20000000-0000-4000-8000-000000000008'$$,
  'P0001', 'errors.notAllowed', 'the owner cannot change paused_until by hand either');

-- Member activity (for the export)
select results_eq('select count(*)::int from public.member_activity()',
  $$select count(*)::int from public.profiles where gym_id = '10000000-0000-4000-8000-000000000001' and role = 'member'$$,
  'member activity has one row per member');
select results_eq($$select visits_30d from public.member_activity() where member_id = '20000000-0000-4000-8000-000000000002'$$,
  array[15], 'Ma Thiri: 13 earlier visits, today''s, and the one added at the top of this file');
select ok((select last_visit > now() - interval '1 hour' from public.member_activity()
           where member_id = '20000000-0000-4000-8000-000000000002'), 'her last visit is today''s check-in');

-- Reports
create temp table month_edge on commit drop as
  select date_trunc('month', now() at time zone 'Asia/Yangon') at time zone 'Asia/Yangon' as t;
select results_eq(
  $$select (public.gym_report(current_date)->>'income')::int$$,
  $$select coalesce(sum(amount), 0)::int from public.payments where paid_at >= (select t from month_edge)$$,
  'the report adds up this month''s income');
select results_eq(
  $$select (public.gym_report(current_date)->>'visits')::int$$,
  $$select count(*)::int from public.check_ins where at >= (select t from month_edge)$$,
  'the report counts this month''s visits');
select is(jsonb_array_length(public.gym_report(current_date)->'by_hour'), 24, 'the report has 24 hours');
select is(jsonb_array_length(public.gym_report(date '2027-02-10')->'by_day'), 28, 'the report has one entry per day of the month');
-- Removing a member keeps their payments and visits in the totals.
create temp table before_removal on commit drop as
  select public.gym_report(current_date) as r, (select count(*)::int from public.payments) as payments;
select results_eq(
  $$with d as (delete from public.profiles where id = '20000000-0000-4000-8000-000000000006' returning 1) select count(*)::int from d$$,
  array[1], 'the owner removes a member');
select results_eq('select count(*)::int from public.payments', 'select payments from before_removal',
  'the removed member''s payments stay');
-- Money and visit counts stay; only the people counts (visitors, new members) drop.
select is(
  (select jsonb_build_object('a', r->'income', 'b', r->'income_prev', 'c', r->'payments', 'd', r->'by_method', 'e', r->'visits', 'f', r->'by_day', 'g', r->'by_hour')
   from (select public.gym_report(current_date) as r) x),
  (select jsonb_build_object('a', r->'income', 'b', r->'income_prev', 'c', r->'payments', 'd', r->'by_method', 'e', r->'visits', 'f', r->'by_day', 'g', r->'by_hour')
   from before_removal),
  'removing a member does not change income or visit totals');
select throws_ok($$select public.create_gym('Second gym', 'Ko Zaw', '09 1')$$, 'P0001', 'errors.alreadyInGym',
  'an account belongs to one gym only');
reset role;

-- ---------------------------------------------------------------- Ma Thiri logs in with the code
select ok((select u.encrypted_password = extensions.crypt(r.code, u.encrypted_password)
           from auth.users u, reset_code r where u.id = '30000000-0000-4000-8000-000000000002'),
  'the one-time code is now Ma Thiri''s password');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok($$update public.profiles set must_change_password = false where id = '20000000-0000-4000-8000-000000000002'$$, 'P0001', 'errors.notAllowed',
  'a member cannot clear the flag without a new password');
select throws_ok('select public.password_changed()', 'P0001', 'errors.samePassword',
  'keeping the one-time code as the password does not count');
reset role;
-- She sets a new password (what supabase.auth.updateUser does).
update auth.users set encrypted_password = extensions.crypt('new-pass-123', extensions.gen_salt('bf'))
  where id = '30000000-0000-4000-8000-000000000002';
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq('select must_change_password from public.password_changed()', array[false],
  'after a real change the flag is cleared');
reset role;

-- ---------------------------------------------------------------- Su Myat installs the app
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a1", "role": "authenticated"}';
select results_eq(
  $$select id from public.join_gym('power1', 'Su Myat', '+95 9 960 777 888')$$,
  array['20000000-0000-4000-8000-000000000005'::uuid],
  'joining with a phone the owner added links to that member');
select results_eq('select count(*)::int from public.payments', array[1], 'the linked member sees their payment history');
select throws_ok($$select public.unlink_member_account('20000000-0000-4000-8000-000000000003')$$,
  'P0001', 'errors.notAllowed', 'a member cannot unlink someone else''s account');
reset role;

-- ---------------------------------------------------------------- the owner unlinks Su Myat's account
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  $$select auth_user_id from public.unlink_member_account('20000000-0000-4000-8000-000000000005')$$,
  array[null::uuid], 'the owner can unlink a member''s app account');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a1", "role": "authenticated"}';
select is_empty('select 1 from public.posts', 'an unlinked account loses access to the gym');
select results_eq($$select id from public.join_gym('POWER1', 'Su Myat', '09 960 777 888')$$,
  array['20000000-0000-4000-8000-000000000005'::uuid], 'an unlinked member can join again');
reset role;

-- ---------------------------------------------------------------- a new member
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a2", "role": "authenticated"}';
select throws_ok($$select public.join_gym('NOPE00', 'Mg Mg', '09 777 666 555')$$, 'P0001', 'errors.invalidCode',
  'a wrong join code is rejected');
select throws_ok($$select public.join_gym('POWER1', 'Copycat', '09 250 111 222')$$, 'P0001', 'errors.phoneTaken',
  'a phone already linked to an account cannot join again');
select results_eq($$select role::text from public.join_gym('POWER1', 'Mg Mg', '09 777 666 555')$$, array['member'],
  'a new person joins as a member');
reset role;

-- ---------------------------------------------------------------- front-desk staff (Ma Hnin)
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select ok((select count(*) >= 8 from public.profiles where role = 'member'), 'staff see the gym''s members');
select ok((select count(*) > 0 from public.payments), 'staff see payments');
select ok((select count(*) = 1 from public.gym_checkin_codes), 'staff can show the check-in QR');
select is_empty('select 1 from public.body_logs', 'staff cannot see members'' body logs');
select lives_ok(
  $$insert into public.profiles (id, gym_id, role, name, phone) values ('20000000-0000-4000-8000-0000000000b1',
    '10000000-0000-4000-8000-000000000001', 'member', 'Walk In', '09 111 000 222')$$,
  'staff add a member');
select throws_ok(
  $$insert into public.profiles (gym_id, role, name, phone) values
    ('10000000-0000-4000-8000-000000000001', 'staff', 'Sneaky', '09 111 000 333')$$,
  '42501', null, 'staff cannot add staff');
select throws_ok(
  $$insert into public.profiles (gym_id, role, name, phone, membership_end) values
    ('10000000-0000-4000-8000-000000000001', 'member', 'Freebie', '09 111 000 444', now() + interval '1 year')$$,
  '42501', null, 'staff cannot add a member who is already paid up');
select throws_ok($$select public.import_members('[{"name": "Freebie", "phone": "09 111 000 444", "ends": "2027-01-01"}]')$$,
  'P0001', 'errors.notAllowed', 'staff cannot import members');
select ok((select membership_end > now() from public.renew_membership('20000000-0000-4000-8000-0000000000b1', 1, 50000, 'cash')),
  'staff renew a membership');
select results_eq($$select member_id from public.owner_check_in('20000000-0000-4000-8000-0000000000b1')$$,
  array['20000000-0000-4000-8000-0000000000b1'::uuid], 'staff check a member in');
select ok((select paused_until is not null from public.pause_membership('20000000-0000-4000-8000-0000000000b1', 7, 'Trip')),
  'staff pause a membership');
select ok((select paused_until is null from public.resume_membership('20000000-0000-4000-8000-0000000000b1')),
  'staff resume a membership');
select results_eq(
  $$update public.profiles set plan_id = '50000000-0000-4000-8000-000000000001'
    where id = '20000000-0000-4000-8000-0000000000b1' returning plan_id$$,
  array['50000000-0000-4000-8000-000000000001'::uuid], 'staff assign a plan');
select ok((select public.reset_member_password('20000000-0000-4000-8000-000000000004') ~ '^\d{8}$'),
  'staff reset a member''s password');
select is_empty($$update public.profiles set name = 'Hacked' where id = '20000000-0000-4000-8000-000000000001' returning id$$,
  'staff cannot edit the owner');
select is_empty($$update public.gyms set name = 'Hacked' returning id$$, 'staff cannot change gym settings or prices');
select is_empty($$delete from public.profiles where id = '20000000-0000-4000-8000-0000000000b1' returning id$$,
  'staff cannot remove members');
select throws_ok($$select public.gym_report(current_date)$$, 'P0001', 'errors.notAllowed', 'staff cannot see reports');
select throws_ok($$select * from public.member_activity()$$, 'P0001', 'errors.notAllowed', 'staff cannot export');
select throws_ok($$select public.rotate_checkin_code()$$, 'P0001', 'errors.notAllowed', 'staff cannot change the check-in code');
select throws_ok($$select public.unlink_member_account('20000000-0000-4000-8000-000000000002')$$,
  'P0001', 'errors.notAllowed', 'staff cannot unlink app accounts');
select throws_ok($$select public.add_staff('Daw Khin', '09 333 222 111')$$, 'P0001', 'errors.notAllowed', 'staff cannot add staff');
select throws_ok($$select public.remove_staff('20000000-0000-4000-8000-000000000009')$$,
  'P0001', 'errors.notAllowed', 'staff cannot remove staff');
select throws_ok(
  $$insert into public.announcements (gym_id, title) values ('10000000-0000-4000-8000-000000000001', 'Hi')$$,
  '42501', null, 'staff cannot post announcements');
select results_eq(
  $$select sent_by from public.log_reminder('20000000-0000-4000-8000-000000000003', 'viber')$$,
  array['20000000-0000-4000-8000-000000000009'::uuid], 'staff log a renewal reminder, signed with their name');
select throws_ok($$select public.log_reminder('20000000-0000-4000-8000-000000000003', 'email')$$,
  'P0001', 'errors.invalidInput', 'a reminder must be sent by SMS or Viber');
select throws_ok($$select public.log_reminder('20000000-0000-4000-8000-000000000001', 'sms')$$,
  'P0001', 'errors.notAllowed', 'reminders go to members only');
select throws_ok(
  $$insert into public.reminders (gym_id, member_id, channel) values
    ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 'sms')$$,
  '42501', null, 'reminders cannot be written directly');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq('select count(*)::int from public.reminders', array[2], 'the owner sees the front desk''s reminders');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is_empty('select 1 from public.reminders', 'members cannot see the reminder list');
select throws_ok($$select public.log_reminder('20000000-0000-4000-8000-000000000002', 'sms')$$,
  'P0001', 'errors.notAllowed', 'members cannot log reminders');
reset role;

-- ---------------------------------------------------------------- the owner adds and removes staff
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq($$select role::text from public.add_staff('Daw Khin', '09 333 222 111')$$, array['staff'],
  'the owner adds a staff member');
select throws_ok($$select public.add_staff('Copy', '09 250 111 222')$$, 'P0001', 'errors.phoneTaken',
  'a phone already in the gym cannot be added as staff');
select throws_ok($$select public.remove_staff('20000000-0000-4000-8000-000000000002')$$,
  'P0001', 'errors.notAllowed', 'remove_staff cannot remove a member');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a4", "role": "authenticated"}';
select results_eq($$select role::text from public.join_gym('POWER1', 'Daw Khin', '09 333 222 111')$$, array['staff'],
  'staff join with the gym code and the phone the owner added');
select ok((select count(*) = 1 from public.gym_checkin_codes), 'a joined staff member has front-desk access');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$select public.remove_staff((select id from public.profiles where name = 'Daw Khin'))$$,
  'the owner removes a staff member');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a4", "role": "authenticated"}';
select is_empty('select 1 from public.profiles where role = ''member''', 'removed staff lose access at once');
reset role;

-- ---------------------------------------------------------------- another gym
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a3", "role": "authenticated"}';
select results_eq($$select role::text from public.create_gym('Iron Club', 'Ko Aung', '09 999 888 777')$$,
  array['owner'], 'a new owner creates a gym');
select ok((select join_code ~ '^[A-HJ-NP-Z2-9]{6}$' from public.gyms),
  'the new gym gets a 6-character join code without look-alike letters');
select ok((select count(*) = 1 and bool_and(code ~ '^[A-HJ-NP-Z2-9]{8}$') from public.gym_checkin_codes),
  'the new gym gets its own check-in code and sees only that one');
select results_eq('select count(*)::int from public.list_gym_people()', array[1],
  'another gym sees none of Power House''s people');
select is_empty('select 1 from public.posts', 'another gym cannot read Power House''s posts');
select is_empty('select 1 from public.gym_leaderboard()', 'another gym''s leaderboard leaves out Power House');
select is_empty('select 1 from public.gym_classes', 'another gym cannot see Power House''s classes');
select is_empty('select 1 from public.membership_pauses', 'another gym cannot see Power House''s pauses');
select throws_ok(
  $$insert into public.comments (post_id, text) values ('60000000-0000-4000-8000-000000000001', 'hi')$$,
  '42501', null, 'another gym cannot comment on Power House''s posts');
reset role;

-- ---------------------------------------------------------------- the owner imports an old member list
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  $$select public.import_members('[
    {"name": " Daw Mya ", "phone": "09 555 000 111", "ends": "2027-03-05", "joined": "2025-01-31"},
    {"name": "U Ba", "phone": "+95 9 555 000 222", "ends": null},
    {"name": "Not Thiri", "phone": "09250111222", "ends": "2030-01-01"}]')$$,
  array[2], 'the owner imports members; a phone already in the gym is skipped');
select results_eq(
  $$select name || ' ' || (membership_end at time zone 'Asia/Yangon')::date || ' ' || (created_at at time zone 'Asia/Yangon')::date
    from public.profiles where phone_key = '959555000111'$$,
  array['Daw Mya 2027-03-05 2025-01-31'], 'the end date and join date are kept');
select results_eq($$select name from public.profiles where phone_key = '959250111222'$$, array['Ma Thiri'],
  'a member already in the gym is not changed by an import');
select is_empty($$select 1 from public.payments p join public.profiles m on m.id = p.member_id where m.phone_key like '959555000%'$$,
  'an import records no payments');
select ok((select membership_end is null from public.profiles where phone_key = '959555000222'), 'without an end date a member is not paid yet');
select throws_ok($$select public.import_members('[{"name": "Ok", "phone": "09 555 000 333"}, {"name": "Bad", "phone": "12"}]')$$,
  'P0001', 'errors.invalidInput', 'an import with a wrong phone number is refused');
select throws_ok($$select public.import_members('[{"name": "Bad", "phone": "09 555 000 333", "ends": "2027-02-31"}]')$$,
  'P0001', 'errors.invalidInput', 'an import with a date that does not exist is refused');
select throws_ok($$select public.import_members('[]')$$, 'P0001', 'errors.invalidInput', 'an empty import is refused');
reset role;
update public.profiles set membership_end = (now() at time zone 'Asia/Yangon')::date::timestamp at time zone 'Asia/Yangon'
  where phone_key = '959555000111';
set local role authenticated;
select lives_ok($$select public.pause_membership((select id from public.profiles where phone_key = '959555000111'), 7)$$,
  'a membership can still be paused on its last day');
select throws_ok($$select public.owner_check_in((select id from public.profiles where phone_key = '959555000111'))$$,
  'P0001', 'errors.paused', 'and then the member cannot be checked in');
reset role;

-- ---------------------------------------------------------------- payment proof
insert into storage.objects (bucket_id, name) values
  ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000001.jpg'), ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000002.jpg'), ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000003.jpg'), ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/payments/90000000-0000-4000-8000-000000000004.jpg'), ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002/payments/90000000-0000-4000-8000-000000000005.jpg');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 50000, 'kbzpay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000009.jpg')$$, 'P0001', 'errors.invalidInput',
  'a proof that was never uploaded is refused');
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 50000, 'kbzpay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/payments/90000000-0000-4000-8000-000000000004.jpg')$$, 'P0001', 'errors.invalidInput',
  'a proof uploaded by someone else is refused');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 50000, 'kbzpay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000001.jpg')$$, 'staff record a payment with its screenshot');
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 50000, 'kbzpay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000001.jpg')$$, 'P0001', 'errors.invalidInput',
  'the same file cannot prove two payments');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 50000, 'wavepay')$$, 'a payment can be recorded without a proof');
select is(public.set_payment_proof((select id from public.payments where method = 'wavepay' and paid_at = now()), '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000002.jpg'), null,
  'staff add a missing proof later');
select throws_ok($$select public.set_payment_proof((select id from public.payments where proof_path = '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000002.jpg'), '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000003.jpg')$$,
  'P0001', 'errors.notAllowed', 'staff cannot replace a proof');
select throws_ok($$select public.set_payment_proof((select id from public.payments where proof_path = '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000002.jpg'), null)$$,
  'P0001', 'errors.notAllowed', 'staff cannot remove a proof');
select is_empty($$update public.payments set proof_path = null where proof_path is not null returning id$$, 'nor by changing the payment directly');
select results_eq($$select count(*)::int from storage.objects where name like '%/payments/%'$$, array[5], 'staff can open the gym''s proofs');
select ok(private.is_payment_proof('10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000001.jpg') and not private.is_payment_proof('10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000003.jpg'), 'only proofs in use are protected from deletion');

set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq($$select count(*)::int from storage.objects where name in ('10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000001.jpg', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000002.jpg')$$, array[2],
  'a member can open the proofs of their own payments');
select is_empty($$select 1 from storage.objects where name in ('10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000003.jpg', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/payments/90000000-0000-4000-8000-000000000004.jpg')$$, 'but no other proof files');
select throws_ok($$select public.set_payment_proof((select id from public.payments limit 1), '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002/payments/90000000-0000-4000-8000-000000000005.jpg')$$, 'P0001', 'errors.notAllowed',
  'a member cannot add a proof');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is_empty($$select 1 from storage.objects where name like '%/payments/%'$$, 'another member cannot open anyone''s proof');

set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(public.set_payment_proof((select id from public.payments where proof_path = '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000002.jpg'), '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/payments/90000000-0000-4000-8000-000000000004.jpg'), '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/payments/90000000-0000-4000-8000-000000000002.jpg',
  'the owner replaces a proof and learns which file it was');
select is(public.set_payment_proof((select id from public.payments where proof_path = '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/payments/90000000-0000-4000-8000-000000000004.jpg'), null), '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/payments/90000000-0000-4000-8000-000000000004.jpg',
  'the owner removes a proof');
select results_eq($$select count(*)::int from public.payments where proof_path is not null$$, array[1], 'one proof is left');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a3", "role": "authenticated"}';
select is_empty($$select 1 from storage.objects where name like '%/payments/%'$$, 'another gym cannot open the proofs');
select throws_ok($$select public.set_payment_proof('00000000-0000-4000-8000-000000000000', null)$$, 'P0001', 'errors.notAllowed',
  'an unknown payment is refused');
reset role;

-- ---------------------------------------------------------------- transaction numbers
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 77000, 'kbzpay', transaction_no => ' ၀၁၀၀ 1234-abc ')$$, 'staff record a transaction number');
select results_eq($$select transaction_no from public.payments where amount = 77000$$, array['01001234ABC'], 'it is stored tidy: Latin digits, no spaces');
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000003', 1, 50000, 'kbzpay', transaction_no => '0100 1234 ABC')$$, 'P0001', 'errors.transactionUsed',
  'the same number cannot quietly pay for two members');
select is_empty($$select 1 from public.payments where amount = 50000 and transaction_no = '01001234ABC'$$, 'and nothing is recorded');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000003', 1, 77002, 'kbzpay', transaction_no => '01001234ABC', allow_repeat => true)$$,
  'unless the front desk confirms it');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000003', 1, 77001, 'wavepay', transaction_no => '')$$, 'the number is optional');
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000003', 1, 50000, 'kbzpay', transaction_no => '12')$$, 'P0001', 'errors.transactionNo', 'a number that is too short is refused');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000003', 1, 77003, 'cash', transaction_no => '01001234ABC')$$, 'cash ignores the number');
select ok((select transaction_no is null from public.payments where amount = 77003), 'and stores none');
select lives_ok($$select public.set_transaction_no((select id from public.payments where amount = 77001), '01001234ABC')$$, 'staff add a missing number; another wallet may use the same one');
select throws_ok($$select public.set_transaction_no((select id from public.payments where amount = 77001), '99999')$$, 'P0001', 'errors.notAllowed', 'staff cannot change a number');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select throws_ok($$select public.set_transaction_no((select id from public.payments limit 1), '99999')$$, 'P0001', 'errors.notAllowed', 'a member cannot set a number');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$select public.set_transaction_no((select id from public.payments where amount = 77001), '5555 6666')$$, 'the owner corrects a number');
select lives_ok($$select public.set_transaction_no((select id from public.payments where amount = 77001), null)$$, 'the owner clears a number');
reset role;

-- ---------------------------------------------------------------- a new phone number is also the new login
insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
  values (gen_random_uuid(), '30000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003', '{"sub": "x", "email": "old@phone.gymo.app"}', 'email', now(), now())
  on conflict do nothing;
create temp table login_before as select id, email from auth.users;
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select lives_ok($$update public.profiles set phone = '09 799 555 001' where auth_user_id = '30000000-0000-4000-8000-000000000003'$$, 'a member changes their own number');
select throws_ok($$update public.profiles set phone = '12345' where auth_user_id = '30000000-0000-4000-8000-000000000003'$$, 'P0001', 'errors.phoneInvalid', 'but not to something they could never log in with');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$update public.profiles set phone = '+95 9 799 555 002' where auth_user_id = '30000000-0000-4000-8000-000000000001'$$, 'the owner changes their own number');
select throws_ok($$update public.profiles set phone = '09 799 555 001' where auth_user_id = '30000000-0000-4000-8000-000000000001'$$, '23505', null, 'not to a number used in the gym');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select lives_ok($$update public.profiles set phone = '09 799 555 009' where auth_user_id = '30000000-0000-4000-8000-000000000009'$$, 'staff change their own number');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a3", "role": "authenticated"}';
select throws_ok($$update public.profiles set phone = '09 799 555 002' where auth_user_id = '30000000-0000-4000-8000-0000000000a3'$$, 'P0001', 'errors.phoneHasAccount', 'nor to the login of someone in another gym');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
update public.profiles set phone = '09 799 555 777' where auth_user_id = '30000000-0000-4000-8000-000000000002';
reset role;
select is((select email::text from auth.users where id = '30000000-0000-4000-8000-000000000003'), '959799555001@phone.gymo.app', 'the member''s login moved');
select is((select identity_data ->> 'email' from auth.identities where user_id = '30000000-0000-4000-8000-000000000003' and provider = 'email'), '959799555001@phone.gymo.app', 'their sign-in identity too');
select is((select email::text from auth.users where id = '30000000-0000-4000-8000-000000000001'), '959799555002@phone.gymo.app', 'the owner''s login moved, typed as +95 or 09');
select is((select email::text from auth.users where id = '30000000-0000-4000-8000-000000000009'), '959799555009@phone.gymo.app', 'the staff login moved');
select is((select email::text from auth.users where id = '30000000-0000-4000-8000-000000000002'), (select email::text from login_before where id = '30000000-0000-4000-8000-000000000002'), 'an owner cannot move someone else''s login');
select is((select count(*)::int from auth.users u join login_before b using (id) where u.email is distinct from b.email), 3, 'nobody else''s login changed');

-- ---------------------------------------------------------------- subscriptions
insert into storage.objects (bucket_id, name) values ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000001.jpg'), ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000002.jpg'), ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000003.jpg'), ('photos', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000004.jpg');
select results_eq($$select id from public.subscription_plans order by sort$$, array['starter', 'growth', 'multi'], 'three plans');
select is(private.gym_status('10000000-0000-4000-8000-000000000001'), 'trial', 'a gym starts on a free trial');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$update public.gyms set paid_until = now() + interval '5 years' where id = '10000000-0000-4000-8000-000000000001'$$, 'P0001', 'errors.notAllowed', 'an owner cannot extend their own subscription');
select throws_ok($$update public.gyms set plan = 'multi' where id = '10000000-0000-4000-8000-000000000001'$$, 'P0001', 'errors.notAllowed', 'or change the plan');
select lives_ok($$update public.gyms set address = 'Bahan' where id = '10000000-0000-4000-8000-000000000001'$$, 'but still edits the gym');
select throws_ok($$select public.request_subscription_payment('growth', 3, 'kbzpay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/payments/x.jpg', '0100 5555')$$, 'P0001', 'errors.proofRequired', 'a payment needs its screenshot');
select lives_ok($$select public.request_subscription_payment('growth', 3, 'kbzpay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000001.jpg', '0100 5555')$$, 'the owner sends a payment');
select results_eq($$select amount, transaction_no from public.subscription_payments$$, $$values (180000, '01005555')$$, 'the server works out the amount');
select throws_ok($$select public.request_subscription_payment('growth', 3, 'kbzpay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000002.jpg', '0100 5555')$$, 'P0001', 'errors.paymentPending', 'one payment waits at a time');
select results_eq($$select count(*)::int from storage.objects where name = '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000001.jpg'$$, array[1], 'the owner opens the screenshot');
select ok(private.is_payment_proof('10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000001.jpg'), 'and it is protected from deletion while in use');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok($$select public.request_subscription_payment('growth', 3, 'kbzpay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000002.jpg', '0100 5555')$$, 'P0001', 'errors.notAllowed', 'staff cannot pay for the gym');
select is_empty($$select 1 from public.subscription_payments$$, 'nor see the gym''s payments to Gymo');
select is_empty($$select 1 from storage.objects where name like '%/billing/%'$$, 'nor open their screenshots');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is_empty($$select 1 from public.subscription_payments$$, 'members cannot see them either');
reset role;
select is((select plan from private.approve_subscription_payment((select id from public.subscription_payments where status = 'pending'))), 'growth',
  'Gymo confirms the payment and the gym moves to that plan');
select ok((select paid_until > now() + interval '3 months 25 days' and not on_trial from public.gyms where id = '10000000-0000-4000-8000-000000000001'),
  'paid for 3 months after the trial days already given');
select is(private.gym_status('10000000-0000-4000-8000-000000000001'), 'active', 'the gym is active');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$select public.request_subscription_payment('starter', 1, 'kbzpay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000002.jpg', '0100 5555')$$, 'the next payment can be sent');
select lives_ok($$select public.cancel_subscription_payment((select id from public.subscription_payments where status = 'pending'))$$, 'and taken back');
reset role;

update public.gyms set paid_until = now() - interval '2 days' where id = '10000000-0000-4000-8000-000000000001';
select is(private.gym_status('10000000-0000-4000-8000-000000000001'), 'grace', 'a few days late: grace');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$insert into public.announcements (gym_id, title) values ('10000000-0000-4000-8000-000000000001', 'Still open')$$, 'everything still works in the grace days');
reset role;
update public.gyms set paid_until = now() - interval '8 days' where id = '10000000-0000-4000-8000-000000000001';
select is(private.gym_status('10000000-0000-4000-8000-000000000001'), 'locked', 'a week late: locked');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$insert into public.announcements (gym_id, title) values ('10000000-0000-4000-8000-000000000001', 'Hi')$$, 'P0001', 'errors.gymLocked', 'a locked gym is read-only');
select throws_ok($$update public.gyms set address = 'Sanchaung' where id = '10000000-0000-4000-8000-000000000001'$$, 'P0001', 'errors.gymLocked', 'also its own details');
select ok((select count(*) > 0 from public.profiles), 'but everything can still be read');
select lives_ok($$select public.request_subscription_payment('growth', 3, 'kbzpay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000003.jpg', '0100 5555')$$, 'and the owner can still pay');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 50000, 'cash')$$, 'P0001', 'errors.gymLocked', 'staff cannot record payments');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select throws_ok($$insert into public.comments (post_id, text) values ('60000000-0000-4000-8000-000000000001', 'hi')$$, 'P0001', 'errors.gymLocked', 'members cannot comment');
select lives_ok($$update public.profiles set name = 'Ko Htet Aung' where auth_user_id = '30000000-0000-4000-8000-000000000003'$$, 'people can still change their own name');
reset role;
select is(private.gym_status((select gym_id from public.profiles where auth_user_id = '30000000-0000-4000-8000-0000000000a3')), 'trial', 'other gyms are not affected');

-- ---------------------------------------------------------------- Gymo admin console
select is(private.add_gymo_admin('09 999 888 777'), '30000000-0000-4000-8000-0000000000a3'::uuid, 'a login becomes a Gymo admin');
select throws_like($$select private.add_gymo_admin('09 111 222 333')$$, 'No Gymo login uses%', 'only an existing login can');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select ok(not public.am_i_gymo_admin(), 'a gym owner is not an admin');
select throws_ok($$select * from public.admin_gyms()$$, 'P0001', 'errors.notAllowed', 'so cannot list the gyms');
select throws_ok($$select * from public.admin_subscription_payments()$$, 'P0001', 'errors.notAllowed', 'or every payment to Gymo');
select throws_ok($$select public.admin_approve_payment((select id from public.subscription_payments where status = 'pending'))$$, 'P0001', 'errors.notAllowed', 'or confirm their own payment');
select throws_ok($$select public.admin_set_gym_subscription('10000000-0000-4000-8000-000000000001', 'multi', now() + interval '1 year', false)$$, 'P0001', 'errors.notAllowed', 'or give their gym free time');
select throws_ok($$select public.admin_set_pay_to('kbzpay', 'Me', '09 123 456 789')$$, 'P0001', 'errors.notAllowed', 'or change where gyms pay');
select throws_ok($$select * from public.admin_income_by_month()$$, 'P0001', 'errors.notAllowed', 'or see Gymo''s income');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a3", "role": "authenticated"}';
select ok(public.am_i_gymo_admin(), 'the admin is one');
select is((select status from public.admin_gyms() where id = '10000000-0000-4000-8000-000000000001'), 'locked', 'and sees every gym with its status');
select ok((select pending and owner_name = 'Ko Zaw' from public.admin_gyms() where id = '10000000-0000-4000-8000-000000000001'), 'its owner and its waiting payment');
select is((select status from public.admin_subscription_payments() limit 1), 'pending', 'waiting payments come first');
select ok((select same_number from public.admin_subscription_payments() where status = 'pending'), 'a reused transaction number is marked');
select is((select count(*)::int from storage.objects where name like '%/billing/%'), 4, 'the admin opens every gym''s payment screenshots');
select is_empty($$select 1 from storage.objects where name like '%/payments/%'$$, 'but not their members'' payments');
select throws_ok($$select public.admin_reject_payment((select id from public.admin_subscription_payments() where status = 'pending'), '  ')$$, 'P0001', 'errors.invalidInput', 'a refusal needs a reason');
select lives_ok($$select public.admin_approve_payment((select id from public.admin_subscription_payments() where status = 'pending'))$$, 'the admin confirms the payment of a locked gym');
select is(private.gym_status('10000000-0000-4000-8000-000000000001'), 'active', 'which unlocks it');
select is((select count(*)::int from public.admin_income_by_month()), 12, 'the admin sees income for 12 months');
select ok((select amount > 0 and payments >= 1 from public.admin_income_by_month() order by month desc limit 1), 'with the payment just confirmed in this month');
select lives_ok($$select public.admin_set_gym_subscription('10000000-0000-4000-8000-000000000001', 'multi', now() + interval '40 days', true)$$, 'the admin sets a plan and trial by hand');
select ok((select plan = 'multi' and on_trial from public.admin_gyms() where id = '10000000-0000-4000-8000-000000000001'), 'and it is saved');
select throws_ok($$select public.admin_set_gym_subscription('10000000-0000-4000-8000-000000000001', 'multi', now() + interval '5 years', false)$$, 'P0001', 'errors.invalidInput', 'but not years ahead');
select lives_ok($$select public.admin_set_pay_to('kbzpay', 'Gymo', '09 777 000 111')$$, 'the admin adds a wallet account');
select lives_ok($$select public.admin_set_pay_to('kbzpay', ' Gymo ', ' 09 777 000 222 ')$$, 'and changes it');
select results_eq($$select account_name, account_no from public.gymo_pay_to$$, $$values ('Gymo', '09 777 000 222')$$, 'one account per wallet, trimmed');
select throws_ok($$select public.admin_set_pay_to('cash', 'Gymo', '0000')$$, 'P0001', 'errors.invalidInput', 'not cash');
select lives_ok($$select public.admin_remove_pay_to('kbzpay')$$, 'the admin removes an account');
select is_empty($$select 1 from public.gymo_pay_to$$, 'and it is gone');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$select public.request_subscription_payment('starter', 1, 'wavepay', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/billing/91000000-0000-4000-8000-000000000004.jpg')$$, 'the owner sends another payment');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a3", "role": "authenticated"}';
select lives_ok($$select public.admin_reject_payment((select id from public.admin_subscription_payments() where status = 'pending'), 'Amount not received')$$, 'the admin refuses it with a reason');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq($$select status, note from public.subscription_payments where proof_path like '%91000000-0000-4000-8000-000000000004.jpg'$$, $$values ('rejected', 'Amount not received')$$, 'the owner sees why');
reset role;
update public.gyms set paid_until = now() - interval '8 days' where id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select set_config('gymo.admin', 'on', true);
select throws_ok($$insert into public.announcements (gym_id, title) values ('10000000-0000-4000-8000-000000000001', 'Hi')$$, 'P0001', 'errors.gymLocked', 'the admin switch does nothing for others');
reset role;

-- ---------------------------------------------------------------- support phone, password codes, deleting accounts
set local "request.jwt.claims" to '{}';
update public.gyms set paid_until = now() + interval '30 days' where id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a3", "role": "authenticated"}';
select lives_ok($$select public.admin_set_support_phone(' 09 777 000 999 ')$$, 'Gymo sets its support phone');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$select public.admin_set_support_phone('09 123 456 789')$$, 'P0001', 'errors.notAllowed', 'an owner cannot change it');
set local role anon;
select results_eq($$select phone from public.gymo_support$$, array['09 777 000 999'], 'everyone sees it, even before logging in');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select matches(public.reset_staff_password('20000000-0000-4000-8000-000000000009'), '^\d{8}$', 'the owner resets a staff password to a one-time code');
select throws_ok($$select public.reset_staff_password('20000000-0000-4000-8000-000000000003')$$, 'P0001', 'errors.notAllowed', 'but not a member''s that way');
select throws_ok($$select public.admin_reset_owner_password('10000000-0000-4000-8000-000000000001')$$, 'P0001', 'errors.notAllowed', 'and cannot reset an owner''s');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok($$select public.reset_staff_password('20000000-0000-4000-8000-000000000009')$$, 'P0001', 'errors.notAllowed', 'staff cannot reset staff passwords');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select throws_ok($$select public.reset_staff_password('20000000-0000-4000-8000-000000000009')$$, 'P0001', 'errors.notAllowed', 'nor can members');
reset role;
update public.gyms set paid_until = now() - interval '8 days' where id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a3", "role": "authenticated"}';
select matches(public.admin_reset_owner_password('10000000-0000-4000-8000-000000000001'), '^\d{8}$', 'Gymo resets an owner''s password, even in a read-only gym');
reset role;
select ok((select bool_and(must_change_password) from public.profiles where id in ('20000000-0000-4000-8000-000000000009', '20000000-0000-4000-8000-000000000001')),
  'both must choose a new password at their next login');
select is_empty($$select 1 from auth.sessions where user_id in ('30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000009')$$,
  'and are signed out everywhere');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$select public.delete_my_account()$$, 'P0001', 'errors.ownerDeletesGym', 'an owner deletes the gym instead');
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select lives_ok($$select public.delete_my_account()$$, 'a member deletes their account, even in a read-only gym');
reset role;
select is_empty($$select 1 from auth.users where id = '30000000-0000-4000-8000-000000000003'$$, 'their login is gone');
select ok((select auth_user_id is null and goal is null from public.profiles where id = '20000000-0000-4000-8000-000000000003'), 'the gym''s member record stays, unlinked');
select is_empty($$select 1 from public.body_logs where member_id = '20000000-0000-4000-8000-000000000003' union all select 1 from public.workout_logs where member_id = '20000000-0000-4000-8000-000000000003'
  union all select 1 from public.posts where author_id = '20000000-0000-4000-8000-000000000003' union all select 1 from public.comments where author_id = '20000000-0000-4000-8000-000000000003'$$,
  'their logs, workouts, posts and comments are gone');
select ok((select count(*) > 0 from public.payments where member_id = '20000000-0000-4000-8000-000000000003'), 'the gym keeps their payments');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select lives_ok($$select public.delete_my_account()$$, 'a staff member deletes their account');
reset role;
select is_empty($$select 1 from public.profiles where id = '20000000-0000-4000-8000-000000000009' union all select 1 from auth.users where id = '30000000-0000-4000-8000-000000000009'$$,
  'their staff record and login are gone');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$select public.delete_my_gym('Power House')$$, 'P0001', 'errors.gymNameMismatch', 'the gym name must be typed exactly');
select lives_ok($$select public.delete_my_gym('Power House Gym', true)$$, 'a check first');
select ok((select count(*) = 1 from public.gyms where id = '10000000-0000-4000-8000-000000000001'), 'deletes nothing');
select lives_ok($$select public.delete_my_gym(' Power House Gym ')$$, 'the owner deletes the gym, even when read-only');
reset role;
select is_empty($$select 1 from public.gyms where id = '10000000-0000-4000-8000-000000000001' union all select 1 from public.profiles where gym_id = '10000000-0000-4000-8000-000000000001'
  union all select 1 from auth.users where id = '30000000-0000-4000-8000-000000000001'$$, 'the gym, its people and the owner''s login are gone');
select ok((select count(*) > 0 and bool_and(gym_id is null and gym_name = 'Power House Gym' and status <> 'pending') from public.subscription_payments),
  'payments to Gymo stay as Gymo''s records, none left waiting');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000a3", "role": "authenticated"}';
select ok((select bool_and(gym_name = 'Power House Gym') from public.admin_subscription_payments()), 'the admin still sees them with the gym''s name');
select ok((select count(*) = 1 from public.admin_gyms()), 'other gyms are untouched');
reset role;

select * from finish();
rollback;
