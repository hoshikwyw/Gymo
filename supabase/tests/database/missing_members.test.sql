-- Members about to quit: paid-up members away for the gym's missing days (10 unless the owner picks 5 to
-- 60) are listed, longest away first, for the owner and front desk; paused and expired members are not.
-- Messages are logged; in the app the member is told. The owner sees who came back within 14 days.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Ids from seed.sql: accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (has the app), -09 Ma Hnin (front desk).
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.id(who text) returns uuid language sql security definer as $$
  select id from public.profiles where name = who and gym_id = '10000000-0000-4000-8000-000000000001'
$$;
create function pg_temp.missing() returns text language sql security definer as $$
  select coalesce(string_agg(p.name || ' ' || m.days, ', ' order by m.days desc, p.name), '')
  from public.missing_members() m join public.profiles p on p.id = m.member_id
  where p.name in ('Ko Lwin', 'Ma Aye', 'Ko Phyo', 'Ko Old', 'Ei Mon', 'Aung Paing')
$$;
create function pg_temp.came(who text) returns void language sql security definer as $$
  insert into public.check_ins (gym_id, member_id, at) values ('10000000-0000-4000-8000-000000000001', pg_temp.id(who), now() + interval '1 hour')
$$;
create function pg_temp.logged() returns text language sql security definer as $$
  select string_agg(p.name || ':' || r.channel, ', ' order by p.name, r.channel)
  from public.reminders r join public.profiles p on p.id = r.member_id where r.kind = 'missing'
$$;
create function pg_temp.told() returns text language sql security definer as $$
  select coalesce(string_agg(p.name || ':' || (n.data ->> 'gym'), ', '), '') from public.notifications n
  join public.profiles p on p.id = n.profile_id where n.kind = 'missYou'
$$;
grant execute on all functions in schema pg_temp to public;

-- Paid-up members: Ko Lwin last came 12 days ago, Ma Aye joined 20 days ago and never came, Ko Phyo came
-- 2 days ago. Ko Old's membership ended. Ei Mon (seed) is paused.
insert into public.profiles (gym_id, role, name, phone, created_at, membership_end) values
  ('10000000-0000-4000-8000-000000000001', 'member', 'Ko Lwin', '09 777 100 001', now() - interval '60 days', now() + interval '20 days'),
  ('10000000-0000-4000-8000-000000000001', 'member', 'Ma Aye', '09 777 100 002', now() - interval '20 days', now() + interval '10 days'),
  ('10000000-0000-4000-8000-000000000001', 'member', 'Ko Phyo', '09 777 100 003', now() - interval '60 days', now() + interval '20 days'),
  ('10000000-0000-4000-8000-000000000001', 'member', 'Ko Old', '09 777 100 004', now() - interval '90 days', now() - interval '5 days');
insert into public.check_ins (gym_id, member_id, at) values
  ('10000000-0000-4000-8000-000000000001', pg_temp.id('Ko Lwin'), now() - interval '12 days'),
  ('10000000-0000-4000-8000-000000000001', pg_temp.id('Ko Phyo'), now() - interval '2 days'),
  ('10000000-0000-4000-8000-000000000001', pg_temp.id('Ko Old'), now() - interval '40 days');
update public.profiles set paused_until = current_date + 5 where name = 'Ei Mon';
set local role authenticated;

select pg_temp.as_user('02');
select throws_ok($$select * from public.missing_members()$$, 'P0001', 'errors.notAllowed', 'members do not see the list');

select pg_temp.as_user('09');
select is(pg_temp.missing(), 'Ma Aye 20, Ko Lwin 12', 'the desk sees who is away 10 days or more, longest first; not paused or expired members');
select throws_ok($$select public.set_missing_days(15)$$, 'P0001', 'errors.notAllowed', 'only the owner sets the days');

select pg_temp.as_user('01');
select throws_ok($$select public.set_missing_days(4)$$, 'P0001', 'errors.invalidInput', 'at least 5 days');
select is((select missing_days from public.set_missing_days(15)), 15, 'the owner picks 15 days');
select is(pg_temp.missing(), 'Ma Aye 20', 'Ko Lwin (12 days) is off the list');
select lives_ok($$select public.set_missing_days(10)$$, 'back to 10');

select pg_temp.as_user('09');
select throws_ok($$select public.log_missing(array[pg_temp.id('Ko Lwin')], 'email')$$, 'P0001', 'errors.invalidInput', 'SMS, Viber or the app');
select is(public.log_missing(array[pg_temp.id('Ko Lwin'), pg_temp.id('Ma Aye'), pg_temp.id('Ko Lwin')], 'sms'), 2, 'one SMS to both (once each)');
select throws_ok($$select public.log_missing(array[pg_temp.id('Ko Lwin')], 'app')$$, 'P0001', 'errors.noAppAccount',
  'in the app only to members who use it');
select is(public.log_missing(array[pg_temp.id('Ma Thiri')], 'app'), 1, 'Ma Thiri gets it in the app');
select is(pg_temp.logged() || ' / ' || pg_temp.told(), 'Ko Lwin:sms, Ma Aye:sms, Ma Thiri:app / Ma Thiri:Power House Gym',
  'every message is logged, and Ma Thiri is told');
select throws_ok($$select public.missing_report(current_date)$$, 'P0001', 'errors.notAllowed', 'only the owner sees the report');

select pg_temp.came('Ko Lwin');
select pg_temp.as_user('01');
select is(public.missing_report(current_date), '{"messaged": 3, "came_back": 1}'::jsonb, 'three messaged, Ko Lwin came back');
select is(pg_temp.missing(), 'Ma Aye 20', 'and he is off the list');

select * from finish();
rollback;
