-- Gym closed days: the owner marks closed days; members get back the closed days their membership
-- covered (not days already paused), at once for days past or when the first day comes; removing a
-- closure takes the days back; everyone is told.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri, -03 Ko Htet,
-- -04 Aung Paing (members), -09 Ma Hnin (front desk); Su Myat (-05) has no login.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.today() returns date language sql security definer as $$
  select private.gym_today('10000000-0000-4000-8000-000000000001')
$$;
-- A member's end date, in days from today.
create function pg_temp.ends_in(n text) returns integer language sql security definer as $$
  select (membership_end at time zone 'Asia/Yangon')::date - pg_temp.today() from public.profiles where id = ('20000000-0000-4000-8000-0000000000' || n)::uuid
$$;
create function pg_temp.set_end(n text, days integer) returns void language sql as $$
  update public.profiles set membership_end = ((pg_temp.today() + days)::timestamp + interval '12 hours') at time zone 'Asia/Yangon', paused_until = null
  where id = ('20000000-0000-4000-8000-0000000000' || n)::uuid
$$;
select pg_temp.set_end('02', 40), pg_temp.set_end('03', -1), pg_temp.set_end('04', -3), pg_temp.set_end('05', 30);
-- Su Myat paused today and tomorrow.
insert into public.membership_pauses (gym_id, member_id, starts, ends, days)
  values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', pg_temp.today(), pg_temp.today() + 1, 2);
create function pg_temp.pushes(k text, title text) returns text language sql security definer as $$
  select coalesce(string_agg(p.name || ' ' || (n.data->>'path'), ', ' order by p.name), '') from public.notifications n
  join public.profiles p on p.id = n.profile_id where n.kind = k and n.data->>'starts' = title
$$;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

select pg_temp.as_user('02');
select throws_ok($$select public.add_closure(pg_temp.today(), pg_temp.today())$$, 'P0001', 'errors.notAllowed', 'only the owner marks closed days');

-- A power cut for the last three days, today included.
select pg_temp.as_user('01');
select lives_ok($$select public.add_closure(pg_temp.today() - 2, pg_temp.today(), 'power', 'No electricity')$$, 'the owner marks the last 3 days closed');
select is(pg_temp.ends_in('02'), 43, 'Ma Thiri (running all 3 days) gets 3 days');
select is(pg_temp.ends_in('03'), 1, 'Ko Htet (ended yesterday) gets the 2 days he had');
select is(pg_temp.ends_in('04'), -3, 'Aung Paing (ended before) gets none');
select is(pg_temp.ends_in('05'), 32, 'Su Myat (paused today) gets the 2 days before her pause');
select results_eq($$select count(*)::int from public.closure_extensions where member_id in ('20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000005')$$, array[3], 'three of them got days, each written down');
select ok((select applied_at is not null from public.gym_closures where kind = 'power'), 'the closure is marked done');
select throws_ok($$select public.add_closure(pg_temp.today(), pg_temp.today() + 2)$$, 'P0001', 'errors.closureOverlap', 'closed days cannot overlap');
select throws_ok($$select public.add_closure(pg_temp.today() + 40, pg_temp.today() + 71)$$, 'P0001', 'errors.invalidInput', 'at most 31 days at a time');

-- Thingyan, in ten days.
select lives_ok($$select public.add_closure(pg_temp.today() + 10, pg_temp.today() + 12, 'holiday', 'Thingyan')$$, 'the owner marks Thingyan, in ten days');
select is(pg_temp.ends_in('02'), 43, 'nothing is added before the first day');
select is(pg_temp.pushes('gymClosed', (pg_temp.today() + 10)::text),
  'Aung Paing /member/today, Ko Htet /member/today, Ma Hnin /owner/dashboard/closures, Ma Thiri /member/today', 'members and the front desk are told');

select pg_temp.as_user('02');
select results_eq($$select kind from public.gym_closures order by starts$$, array['power', 'holiday'], 'members see the closed days');
select results_eq($$select days from public.closure_extensions$$, array[3], 'and only the days they got');
select results_eq($$select (data->>'days')::int from public.notifications where kind = 'closureDays'$$, array[3], 'Ma Thiri is told she got 3 days');

-- The first day comes (moved into the past here): the hourly job adds the days.
reset role;
update public.gym_closures set starts = pg_temp.today() - 12, ends = pg_temp.today() - 10 where kind = 'holiday';
select private.apply_due_closures();
select is(pg_temp.ends_in('02'), 46, 'on its first day the hourly job gives Ma Thiri 3 more days');
set local role authenticated;

select pg_temp.as_user('09');
select throws_ok($$select public.remove_closure((select id from public.gym_closures where kind = 'power'))$$, 'P0001', 'errors.notAllowed',
  'the front desk cannot remove closed days');
select pg_temp.as_user('01');
select lives_ok($$select public.remove_closure((select id from public.gym_closures where kind = 'power'))$$, 'the owner removes the power cut');
select is(pg_temp.ends_in('02') || ' ' || pg_temp.ends_in('03') || ' ' || pg_temp.ends_in('05'), '43 2 33', 'the days it gave are taken back (the Thingyan days stay)');

select * from finish();
rollback;
