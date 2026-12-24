-- Bring-a-friend tests: members have codes; a friend joins with a code or is added as "brought by";
-- the friend's first membership payment gives the member free days, once; "brought by" can be set only
-- while it can still count; the reward can be turned off; members and the owner see their numbers.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Ids from seed.sql: gym 10000000-…-01 (code POWER1); accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri
-- and -03 Ko Htet (members), -09 Ma Hnin (front desk); profiles 20000000-… alike, plus -05 Su Myat.
insert into auth.users (id, aud, role, email) values
  ('30000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', '959777000111@phone.gymo.app');
insert into public.push_devices (token, profile_id, platform) values (repeat('e', 40), '20000000-0000-4000-8000-000000000002', 'android');
create temporary table seen (k text primary key, v text, t timestamptz);
grant all on seen to public;
insert into seen select 'thiri_end', null, membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000002';
insert into seen select 'htet_end', null, membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000003';
insert into seen select 'thiri_code', referral_code, null from public.profiles where id = '20000000-0000-4000-8000-000000000002';
create function pg_temp.s(k text) returns text language sql as $$ select v from seen where seen.k = s.k $$;
create function pg_temp.t(k text) returns timestamptz language sql as $$ select t from seen where seen.k = t.k $$;
create function pg_temp.id(n text) returns uuid language sql as $$ select id from public.profiles where name = n $$;
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on all functions in schema pg_temp to public;

select ok(pg_temp.s('thiri_code') ~ '^[A-Z0-9]{6}$', 'members have an invite code');

set local role authenticated;
select pg_temp.as_user('01');
select lives_ok($$update public.gyms set referral_days = 7 where id = '10000000-0000-4000-8000-000000000001'$$, 'the owner gives 7 days for each friend');

-- ---------------------------------------------------------------- added by the front desk
select pg_temp.as_user('09');
select lives_ok($$insert into public.profiles (gym_id, role, name, phone, referred_by)
  values ('10000000-0000-4000-8000-000000000001', 'member', 'Ko Aung', '09 777 000 222', '20000000-0000-4000-8000-000000000002')$$,
  'the desk adds Ko Aung, brought by Ma Thiri');
select ok((select referral_code from public.profiles where name = 'Ko Aung') is not null, 'he gets his own code');
select throws_ok($$insert into public.profiles (gym_id, role, name, phone, referred_by)
  values ('10000000-0000-4000-8000-000000000001', 'member', 'Ko Min', '09 777 000 333', '20000000-0000-4000-8000-000000000009')$$,
  'P0001', 'errors.invalidInput', 'only a member can bring a friend');
select lives_ok($$select public.renew_membership(pg_temp.id('Ko Aung'), 1, 50000, 'cash')$$, 'Ko Aung pays his first month');
select is((select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000002'),
  greatest(pg_temp.t('thiri_end'), now()) + interval '7 days', 'Ma Thiri gets 7 free days');
select lives_ok($$select public.renew_membership(pg_temp.id('Ko Aung'), 1, 50000, 'cash')$$, 'his second month');
select results_eq($$select count(*)::int, sum(days)::int from public.referral_rewards$$, $$values (1, 7)$$, 'rewards once');
select throws_ok($$select public.set_referrer(pg_temp.id('Ko Aung'), null)$$, 'P0001', 'errors.referralLocked', 'a rewarded friend stays as is');
select throws_ok($$select public.set_referrer('20000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000002')$$,
  'P0001', 'errors.referralTooLate', 'a member who paid weeks ago cannot be given a referrer now');

-- Set right after the first payment: the reward comes at once.
select lives_ok($$insert into public.profiles (gym_id, role, name, phone) values ('10000000-0000-4000-8000-000000000001', 'member', 'Ma Ei', '09 777 000 444')$$,
  'the desk adds Ma Ei');
select lives_ok($$select public.renew_membership(pg_temp.id('Ma Ei'), 1, 50000, 'cash')$$, 'she pays');
select lives_ok($$select public.set_referrer(pg_temp.id('Ma Ei'), '20000000-0000-4000-8000-000000000003')$$, 'then the desk remembers Ko Htet brought her');
select is((select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000003'),
  greatest(pg_temp.t('htet_end'), now()) + interval '7 days', 'Ko Htet gets his 7 days right away');

-- ---------------------------------------------------------------- joining with a code
select pg_temp.as_user('a1');
select results_eq(format($$select referred_by from public.join_gym('POWER1', 'Ma Su', '09 777 000 111', '%s')$$, lower(pg_temp.s('thiri_code'))),
  $$values ('20000000-0000-4000-8000-000000000002'::uuid)$$, 'Ma Su joins with Ma Thiri''s code');
select throws_ok($$update public.profiles set referred_by = null where name = 'Ma Su'$$, 'P0001', 'errors.notAllowed', 'and cannot change who brought her');

-- ---------------------------------------------------------------- what each one sees
select pg_temp.as_user('02');
select results_eq($$select jsonb_array_length(r->'friends'), (r->>'earned')::int, (r->>'days')::int from public.my_referrals() r$$,
  $$values (2, 7, 7)$$, 'Ma Thiri sees 2 friends and 7 days earned');
select pg_temp.as_user('01');
select results_eq($$select (r->>'rewards')::int, r->'top'->0->>'name', (r->'top'->0->>'friends')::int from public.referral_report(current_date) r$$,
  $$values (2, 'Ma Thiri'::text, 2)$$, 'the owner sees 2 rewards, Ma Thiri first with 2 friends');

reset role;
select results_eq($$select count(*)::int from private.push_queue where kind = 'referralReward' and profile_id = '20000000-0000-4000-8000-000000000002'$$,
  array[1], 'Ma Thiri is told about her free days');

select * from finish();
rollback;
