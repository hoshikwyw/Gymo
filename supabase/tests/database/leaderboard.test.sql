-- The attendance leaderboard: days at the gym (a day counts once) this week, month or year; members can
-- keep themselves off the board; only members of my gym are on it.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member).
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.local(d timestamp) returns timestamptz language sql as $$ select d at time zone 'Asia/Yangon' $$;
create function pg_temp.now_local() returns timestamp language sql as $$ select now() at time zone 'Asia/Yangon' $$;
-- A new member with visits we control: twice today, once on the last day of last month, once last year.
insert into public.profiles (id, gym_id, role, name, phone) values
  ('20000000-0000-4000-8000-000000000077', '10000000-0000-4000-8000-000000000001', 'member', 'Zaw Runner', '09 777 000 111');
insert into public.check_ins (gym_id, member_id, at) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000077', now() - interval '1 minute'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000077', now() - interval '2 minutes'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000077', pg_temp.local(date_trunc('month', pg_temp.now_local()) - interval '12 hours')),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000077', pg_temp.local(date_trunc('year', pg_temp.now_local()) - interval '12 hours'));
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

select pg_temp.as_user('02');
select results_eq($$select visits from public.gym_leaderboard('week') where member_id = '20000000-0000-4000-8000-000000000077'$$,
  array[1], 'two check-ins today are one day this week');
select results_eq($$select visits from public.gym_leaderboard() where member_id = '20000000-0000-4000-8000-000000000077'$$,
  array[1], 'this month (the default): one day');
-- Last month is this year too, unless it is January.
select results_eq($$select visits from public.gym_leaderboard('year') where member_id = '20000000-0000-4000-8000-000000000077'$$,
  $$select case when extract(month from pg_temp.now_local()) > 1 then 2 else 1 end$$, 'this year: last month counts, last year does not');
select throws_ok($$select * from public.gym_leaderboard('forever')$$, 'P0001', 'errors.invalidInput', 'only week, month or year');
select ok((select bool_and(r.rank = (select count(*) + 1 from public.gym_leaderboard('month') x where x.visits > r.visits))
  from public.gym_leaderboard('month') r), 'ties share a rank');

-- Keeping off the board.
select lives_ok($$update public.profiles set hide_from_leaderboard = true where id = '20000000-0000-4000-8000-000000000002'$$,
  'Ma Thiri keeps herself off the board');
select is_empty($$select 1 from public.gym_leaderboard() where member_id = '20000000-0000-4000-8000-000000000002'$$,
  'she is not on it');
select results_eq($$select hide_from_leaderboard from public.profiles where id = '20000000-0000-4000-8000-000000000002'$$, array[true],
  'her choice is kept');
select pg_temp.as_user('01');
select is_empty($$select 1 from public.gym_leaderboard() where member_id = '20000000-0000-4000-8000-000000000001'$$,
  'the owner is never on the board');

select * from finish();
rollback;
