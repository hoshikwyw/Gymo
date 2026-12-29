-- How busy is it now: visits in the last 90 minutes and the usual visits per hour of today's weekday, at
-- a branch; members get nothing when the owner turns it off.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Ids from seed.sql: gym 10000000-…-01 (Asia/Yangon); accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri
-- (member), -09 Ma Hnin (front desk). A branch of our own keeps the seed's visits out of the counts.
insert into public.branches (id, gym_id, name) values ('40000000-0000-4000-8000-0000000000b1', '10000000-0000-4000-8000-000000000001', 'Quiet branch');
create function pg_temp.at_local(days integer, h integer) returns timestamptz language sql as $$
  select ((now() at time zone 'Asia/Yangon')::date - days + make_interval(hours => h)) at time zone 'Asia/Yangon'
$$;
create function pg_temp.visit(t timestamptz) returns void language sql as $$
  insert into public.check_ins (gym_id, member_id, branch_id, at)
  values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-0000000000b1', t)
$$;
-- Now: 2 in the last 90 minutes, 1 two hours ago.
select pg_temp.visit(now() - interval '30 minutes'), pg_temp.visit(now() - interval '10 minutes'), pg_temp.visit(now() - interval '2 hours');
-- The last four weeks: 2 at 6 pm on each of today's weekday, and 1 at 7 am once; others don't count.
select pg_temp.visit(pg_temp.at_local(d, 18)), pg_temp.visit(pg_temp.at_local(d, 18) + interval '20 minutes') from unnest(array[7, 14, 21, 28]) d;
select pg_temp.visit(pg_temp.at_local(7, 7));
select pg_temp.visit(pg_temp.at_local(6, 18)), pg_temp.visit(pg_temp.at_local(35, 18));

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.busy() returns jsonb language sql as $$ select public.gym_busy('40000000-0000-4000-8000-0000000000b1') $$;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

select pg_temp.as_user('02');
select is((pg_temp.busy()->>'now')::int, 2, 'a member sees 2 people came in the last 90 minutes');
select is((pg_temp.busy()->'hours'->>18)::numeric, 2.0, 'usually 2 at 6 pm on this weekday');
select is((pg_temp.busy()->'hours'->>7)::numeric, 0.3, 'and 0.3 at 7 am (1 in four weeks)');
select is(jsonb_array_length(pg_temp.busy()->'hours'), 24, 'an hour for each hour of the day');
select is((pg_temp.busy()->>'hour')::int, extract(hour from now() at time zone 'Asia/Yangon')::int, 'the hour it is in Yangon');
select throws_ok($$select public.set_show_busy(false)$$, 'P0001', 'errors.notAllowed', 'only the owner turns it off');

select pg_temp.as_user('01');
select lives_ok($$select public.set_show_busy(false)$$, 'the owner turns it off for members');
select is((pg_temp.busy()->>'on')::boolean, false, 'the owner still sees it, marked off');

select pg_temp.as_user('02');
select is(pg_temp.busy(), null, 'members see nothing');
select pg_temp.as_user('09');
select is((pg_temp.busy()->>'now')::int, 2, 'the front desk still sees it');

select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$select public.gym_busy()$$, 'P0001', 'errors.notAllowed', 'nobody outside a gym');

select * from finish();
rollback;
