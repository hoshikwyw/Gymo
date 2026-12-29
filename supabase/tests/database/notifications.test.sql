-- Notifications inbox: every message is saved for people with a login (with or without a phone for
-- push); announcements go to everyone, members or staff; the Gymo team sends messages to gym teams,
-- members or everyone, in one gym or all; people read and mark only their own.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri, -03 Ko Htet,
-- -04 Aung Paing (members), -09 Ma Hnin (front desk). Su Myat (-05) has no login.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.names(k text, title text) returns text language sql security definer as $$
  select coalesce(string_agg(p.name, ', ' order by p.name), '') from public.notifications n join public.profiles p on p.id = n.profile_id
  where n.kind = k and coalesce(n.data->>'title', n.data->>'date') = title
$$;
create function pg_temp.teams() returns integer language sql security definer as $$
  select count(*)::int from public.profiles where auth_user_id is not null and role <> 'member'
$$;
-- Another gym with an owner and a member, and a Gymo admin.
insert into auth.users (id, aud, role, email) values
  ('30000000-0000-4000-8000-0000000000b1', 'authenticated', 'authenticated', '959111000001@phone.gymo.app'),
  ('30000000-0000-4000-8000-0000000000b2', 'authenticated', 'authenticated', '959111000002@phone.gymo.app'),
  ('30000000-0000-4000-8000-0000000000b9', 'authenticated', 'authenticated', '959111000009@phone.gymo.app');
insert into public.gyms (id, name, join_code) values ('10000000-0000-4000-8000-0000000000b0', 'Other Gym', 'OTHERB');
insert into public.profiles (id, gym_id, auth_user_id, role, name, phone) values
  ('20000000-0000-4000-8000-0000000000b1', '10000000-0000-4000-8000-0000000000b0', '30000000-0000-4000-8000-0000000000b1', 'owner', 'Other Owner', '09 111 000 001'),
  ('20000000-0000-4000-8000-0000000000b2', '10000000-0000-4000-8000-0000000000b0', '30000000-0000-4000-8000-0000000000b2', 'member', 'Other Member', '09 111 000 002');
insert into private.gymo_admins (auth_user_id) values ('30000000-0000-4000-8000-0000000000b9');
-- Something the gym sends (a renewal) and something Gymo sends (the plan's end), straight to the queue.
select private.queue_push(array['20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000005']::uuid[], 'renewed', '{"date": "2027-03-01"}');
select private.queue_push(array['20000000-0000-4000-8000-000000000001']::uuid[], 'planEnds', '{"date": "2027-03-01"}');
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

select is(pg_temp.names('renewed', '2027-03-01'), 'Aung Paing', 'a message is saved for people with a login, phone or not (not for Su Myat, who has none)');
select results_eq($$select sender from public.notifications n where kind in ('renewed', 'planEnds') order by kind$$, array[]::text[],
  'nobody reads others'' notifications');
select pg_temp.as_user('01');
select results_eq($$select sender from public.notifications where kind = 'planEnds' and data->>'date' = '2027-03-01'$$, array['gymo'], 'the plan''s end comes from Gymo');
select pg_temp.as_user('04');
select results_eq($$select sender from public.notifications where kind = 'renewed' and data->>'date' = '2027-03-01'$$, array['gym'], 'a renewal comes from the gym');

-- Announcements, by who they are for.
select pg_temp.as_user('01');
select lives_ok($$insert into public.announcements (title, body, audience) values ('Members only', 'Free yoga on Sunday', 'members'),
  ('Desk meeting', 'Monday 9:00', 'staff'), ('Closed Thingyan', '', 'everyone')$$, 'the owner sends to members, to staff and to everyone');
select is(pg_temp.names('announcement', 'Members only'), 'Aung Paing, Ko Htet, Ma Thiri', 'members only: the members with a login');
select is(pg_temp.names('announcement', 'Desk meeting'), 'Ma Hnin', 'staff only: the front desk (not the owner who sent it)');
select is(pg_temp.names('announcement', 'Closed Thingyan'), 'Aung Paing, Ko Htet, Ma Hnin, Ma Thiri', 'everyone, except whoever sent it');
select throws_ok($$insert into public.announcements (title, audience) values ('Hi', 'owners')$$, '23514', null, 'only everyone, members or staff');
select results_eq($$select title from public.announcements where title in ('Members only', 'Desk meeting', 'Closed Thingyan') order by title$$,
  array['Closed Thingyan', 'Desk meeting', 'Members only'], 'the owner sees all of them');
select pg_temp.as_user('02');
select results_eq($$select title from public.announcements where title in ('Members only', 'Desk meeting', 'Closed Thingyan') order by title$$,
  array['Closed Thingyan', 'Members only'], 'a member sees those for everyone and for members');
select results_eq($$select data->>'body' from public.notifications where kind = 'announcement' and data->>'title' = 'Members only'$$,
  array['Free yoga on Sunday'], 'her notification has the announcement''s text');
select pg_temp.as_user('09');
select results_eq($$select title from public.announcements where title in ('Members only', 'Desk meeting', 'Closed Thingyan') order by title$$,
  array['Closed Thingyan', 'Desk meeting'], 'the front desk sees those for everyone and for staff');

-- Reading and marking read.
select pg_temp.as_user('02');
select throws_ok($$insert into public.notifications (profile_id, kind) values ('20000000-0000-4000-8000-000000000002', 'x')$$, '42501', null,
  'nobody writes notifications directly');
select is(public.mark_notifications_read((select array_agg(id) from public.notifications where data->>'title' = 'Members only')), 1,
  'Ma Thiri marks one read');
select ok(public.mark_notifications_read(array(select id from public.notifications)) >= 1, 'then the rest');
select is((select count(*)::int from public.notifications where read_at is null), 0, 'all hers are read');
select pg_temp.as_user('03');
select is((select count(*)::int from public.notifications where read_at is null and data->>'title' in ('Members only', 'Closed Thingyan')), 2, 'Ko Htet''s are still unread');

-- Messages from the Gymo team.
select throws_ok($$select public.admin_send_message('everyone', null, 'Hi', '')$$, 'P0001', 'errors.notAllowed', 'only Gymo admins send messages');
select pg_temp.as_user('b9');
select is(public.admin_send_message('teams', null, 'New: leaderboard', 'Members can now see who comes most.'),
  pg_temp.teams(), 'Gymo writes to every gym''s team');
select is(public.admin_send_message('members', '10000000-0000-4000-8000-0000000000b0', 'Welcome', ''), 1, 'and to the members of one gym');
select throws_ok($$select public.admin_send_message('all', null, 'Hi', '')$$, 'P0001', 'errors.invalidInput', 'to teams, members or everyone only');
select results_eq($$select audience || ' ' || coalesce(gym_name, 'all gyms') || ' ' || recipients from public.admin_messages() order by created_at, title$$,
  $$values ('teams all gyms ' || pg_temp.teams()), ('members Other Gym 1')$$,
  'the admin app lists what was sent, to whom and to how many');
reset role;
select is(pg_temp.names('gymoMessage', 'Welcome') || ' / ' || (select string_agg(distinct sender || ' ' || (data->>'path'), ',') from public.notifications where kind = 'gymoMessage'),
  'Other Member / gymo /member/notifications,gymo /owner/notifications', 'from Gymo, opening the notifications page for members and for teams');

select * from finish();
rollback;
