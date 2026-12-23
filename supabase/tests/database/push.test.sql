-- Push notification tests: registering phones, what gets queued for whom, the 9:00 reminders and
-- the sender's functions. Run with `npm run db:test`. Everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- Ids from seed.sql: profiles 20000000-…-01 Ko Zaw (owner), -02 Ma Thiri, -03 Ko Htet (ends in 3 days),
-- -04 Aung Paing (expired), -05 Su Myat (no account yet), -09 Ma Hnin (front desk). Post 60000000-…-03 is Ko Htet's.
insert into auth.users (id, aud, role, email) values
  ('30000000-0000-4000-8000-0000000000b1', 'authenticated', 'authenticated', '959960777888@phone.gymo.app');

-- ---------------------------------------------------------------- registering
set local role anon;
select throws_ok($$select public.register_push_device(repeat('a', 40), 'android', 'en')$$, '42501', null,
  'signed-out visitors cannot register a phone');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select lives_ok($$select public.register_push_device('thiri-phone-token-0000000000', 'android', 'my')$$,
  'a member registers their phone');
select lives_ok($$select public.register_push_device('thiri-phone-token-0000000000', 'android', 'en')$$,
  'registering again only updates the language');
select throws_ok($$select public.register_push_device('short', 'android', 'en')$$, 'P0001', 'errors.invalidInput',
  'a token that is too short is refused');
select throws_ok($$select public.register_push_device(repeat('a', 40), 'windows', 'en')$$, 'P0001', 'errors.invalidInput',
  'an unknown platform is refused');
select throws_ok($$select public.register_push_device(repeat('a', 40), 'android', 'fr')$$, 'P0001', 'errors.invalidInput',
  'an unknown language is refused');
select is_empty($$select 1 from public.push_devices$$, 'nobody reads the phone list directly');
select throws_ok($$insert into public.push_devices (token, profile_id, platform) values (repeat('b', 40), '20000000-0000-4000-8000-000000000004', 'android')$$,
  '42501', null, 'nobody writes the phone list directly');
select throws_ok($$select * from public.push_take()$$, '42501', null, 'people cannot take the send queue');
select throws_ok($$select public.push_forget(array['thiri-phone-token-0000000000'])$$, '42501', null,
  'people cannot remove other phones');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select public.register_push_device('htet-phone-token-00000000000', 'android', 'en');
select lives_ok($$select public.unregister_push_device('thiri-phone-token-0000000000')$$,
  'unregistering someone else''s phone does nothing');
reset role;
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select public.register_push_device('zaw-phone-token-000000000000', 'android', 'my');
reset role;
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select public.register_push_device('hnin-phone-token-00000000000', 'android', 'my');
reset role;

select results_eq($$select count(*)::int from public.push_devices$$, array[4], 'four phones are registered');
select results_eq($$select lang from public.push_devices where token = 'thiri-phone-token-0000000000'$$, array['en'],
  'the language follows the last registration');

-- ---------------------------------------------------------------- what gets queued
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
insert into public.announcements (title) values ('Closed on Thingyan');
reset role;
select results_eq(
  $$select string_agg(p.name || ' ' || (q.data->>'path'), ', ' order by p.name) from private.push_queue q join public.profiles p on p.id = q.profile_id where q.kind = 'announcement'$$,
  array['Ko Htet /member/today, Ma Hnin /owner/more, Ma Thiri /member/today'],
  'an announcement goes to everyone with a phone except whoever posted it, each to their own screen');
select results_eq($$select distinct data->>'title' from private.push_queue where kind = 'announcement'$$, array['Closed on Thingyan'],
  'the announcement''s title goes with it');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
insert into public.comments (post_id, text) values ('60000000-0000-4000-8000-000000000003', 'Count me in!');
reset role;
select results_eq(
  $$select p.name || ': ' || (q.data->>'name') from private.push_queue q join public.profiles p on p.id = q.profile_id where q.kind = 'comment'$$,
  array['Ko Htet: Ma Thiri'], 'a comment tells the post''s author who commented');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
insert into public.comments (post_id, text) values ('60000000-0000-4000-8000-000000000003', 'See you at 6');
reset role;
select results_eq($$select count(*)::int from private.push_queue where kind = 'comment'$$, array[1],
  'commenting on your own post sends nothing');

-- The front desk renews Ma Thiri and Aung Paing (who has no phone registered).
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 50000, 'cash');
select public.renew_membership('20000000-0000-4000-8000-000000000004', 1, 50000, 'cash');
reset role;
select results_eq(
  $$select (q.data->>'date')::date = (p.membership_end at time zone 'Asia/Yangon')::date from private.push_queue q join public.profiles p on p.id = q.profile_id where q.kind = 'renewed'$$,
  array[true], 'a renewal tells the member their new last day');
select is_empty($$select 1 from private.push_queue where profile_id = '20000000-0000-4000-8000-000000000004'$$,
  'nothing is queued for someone with no phone registered');

-- Su Myat, added by the owner, joins with the gym code.
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-0000000000b1", "role": "authenticated"}';
select public.join_gym('POWER1', 'Su Myat', '09 960 777 888');
reset role;
select results_eq(
  $$select string_agg(p.name, ', ' order by p.name) from private.push_queue q join public.profiles p on p.id = q.profile_id where q.kind = 'memberJoined'$$,
  array['Ko Zaw, Ma Hnin'], 'the owner and the front desk hear that a member joined');
select results_eq($$select distinct data->>'path' from private.push_queue where kind = 'memberJoined'$$,
  array['/owner/members/20000000-0000-4000-8000-000000000005'], 'tapping it opens the member');

-- ---------------------------------------------------------------- 9:00 reminders
delete from private.push_queue;
select private.queue_daily_pushes();
select results_eq(
  $$select string_agg(p.name || ' ' || q.kind, ', ' order by p.name) from private.push_queue q join public.profiles p on p.id = q.profile_id where p.role = 'member'$$,
  array['Ko Htet endsSoon'], 'a member hears three days before their last day');
select results_eq(
  $$select count(*)::int from private.push_queue where kind = 'deskSummary' and (data->>'ending')::int > 0$$,
  array[2], 'the owner and the front desk get the week''s list');
select is_empty($$select 1 from private.push_queue where kind in ('planEnds', 'planLocks')$$,
  'nothing about the Gymo plan while it has long to run');

update public.gyms set paid_until = now() + interval '3 days' where id = '10000000-0000-4000-8000-000000000001';
delete from private.push_queue;
select private.queue_daily_pushes();
select results_eq(
  $$select p.name from private.push_queue q join public.profiles p on p.id = q.profile_id where q.kind = 'planEnds'$$,
  array['Ko Zaw'], 'only the owner hears that the Gymo plan ends in three days');

update public.gyms set paid_until = now() - interval '6 days' where id = '10000000-0000-4000-8000-000000000001';
delete from private.push_queue;
select private.queue_daily_pushes();
select results_eq($$select count(*)::int from private.push_queue where kind = 'planLocks'$$, array[1],
  'the owner hears the day before the gym becomes read-only');
update public.gyms set paid_until = now() + interval '30 days' where id = '10000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------- the sender
set local role service_role;
select results_eq($$select count(*)::int from public.push_take(1)$$, array[1], 'the sender takes rows a few at a time');
select ok((select count(*) from public.push_take()) > 0, 'then the rest');
select lives_ok($$select public.push_forget(array['htet-phone-token-00000000000'])$$, 'the sender forgets a dead token');
reset role;
select is_empty($$select 1 from private.push_queue$$, 'taken rows leave the queue');
select results_eq($$select count(*)::int from public.push_devices$$, array[3], 'the dead token is gone');
select lives_ok($$select private.send_queued_pushes()$$, 'sending with nothing set up does nothing');

select * from finish();
rollback;
