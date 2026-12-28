-- Birthdays and milestones: a member sets their birthday; the desk sees birthdays, anniversaries of the
-- first membership payment and visit milestones around today, greets each once (on a birthday with the
-- owner's gift of free days) and the member gets a push. Members see none of it.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member),
-- -09 Ma Hnin (front desk); profiles 20000000-…-02 Ma Thiri, -03 Ko Htet, -05 Su Myat, -09 Ma Hnin.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Yangon')::date $$;
-- Ma Thiri's phone, so her notifications are queued.
insert into public.push_devices (token, profile_id, platform) values (repeat('b', 40), '20000000-0000-4000-8000-000000000002', 'android');
-- Ko Htet: old visits so that his latest (a few days ago) is his 50th.
insert into public.check_ins (gym_id, member_id, at)
select '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', now() - interval '400 days' + make_interval(days => i)
from generate_series(1, 50 - (select count(*)::int from public.check_ins where member_id = '20000000-0000-4000-8000-000000000003')) i;
-- Su Myat: her first membership was paid a year ago today.
insert into public.payments (gym_id, member_id, amount, method, months, paid_at)
values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', 50000, 'cash', 1,
        ((pg_temp.today() - interval '1 year')::date + time '12:00')::timestamp at time zone 'Asia/Yangon');
create temp table before_end (e timestamptz);
grant all on before_end to public;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

-- ---------------------------------------------------------------- the birthday
select pg_temp.as_user('02');
select lives_ok($$update public.profiles set birth_month = extract(month from pg_temp.today()), birth_day = extract(day from pg_temp.today())
  where id = '20000000-0000-4000-8000-000000000002'$$, 'Ma Thiri sets her birthday: today');
select throws_ok($$update public.profiles set birth_month = 2, birth_day = 30 where id = '20000000-0000-4000-8000-000000000002'$$,
  '23514', null, 'a day that does not exist is refused');
select throws_ok($$select * from public.list_celebrations()$$, 'P0001', 'errors.notAllowed', 'members cannot see the list');
select results_eq($$select count(*)::int from public.celebrations$$, array[0], 'members cannot read greetings');

-- ---------------------------------------------------------------- who to celebrate
select pg_temp.as_user('09');
select results_eq($$select value from public.list_celebrations() where member_id = '20000000-0000-4000-8000-000000000002' and kind = 'birthday'$$,
  array[extract(year from pg_temp.today())::int], 'the desk sees her birthday, this year');
select results_eq($$select value || ' ' || (on_date >= pg_temp.today() - 7) from public.list_celebrations()
  where member_id = '20000000-0000-4000-8000-000000000003' and kind = 'visits'$$, array['50 true'], 'Ko Htet reached 50 visits this week');
select results_eq($$select value || ' ' || (on_date = pg_temp.today()) from public.list_celebrations()
  where member_id = '20000000-0000-4000-8000-000000000005' and kind = 'anniversary'$$, array['1 true'], 'Su Myat: 1 year today');

-- ---------------------------------------------------------------- the owner's gift
select throws_ok($$select public.set_birthday_gift(7)$$, 'P0001', 'errors.notAllowed', 'the desk cannot set the gift');
select pg_temp.as_user('01');
select throws_ok($$select public.set_birthday_gift(31)$$, 'P0001', 'errors.invalidInput', 'at most 30 free days');
select results_eq($$select birthday_gift_days from public.set_birthday_gift(7)$$, array[7], 'the owner gives 7 free days on a birthday');

-- ---------------------------------------------------------------- greeting
select pg_temp.as_user('09');
insert into before_end select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000002';
select throws_ok($$select public.celebrate('20000000-0000-4000-8000-000000000003', 'visits', 50, 'sms', true)$$,
  'P0001', 'errors.invalidInput', 'the gift is for birthdays only');
select results_eq($$select gift_days || ' ' || channel from public.celebrate('20000000-0000-4000-8000-000000000002', 'birthday',
  extract(year from pg_temp.today())::int, 'sms', true)$$, array['7 sms'], 'the desk greets Ma Thiri by SMS with the gift');
select results_eq($$select (select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000002') - e from before_end$$,
  array[interval '7 days'], 'her membership runs 7 days longer');
select throws_ok($$select public.celebrate('20000000-0000-4000-8000-000000000002', 'birthday', extract(year from pg_temp.today())::int, 'sms')$$,
  'P0001', 'errors.alreadyGreeted', 'each occasion is greeted once');
select throws_ok($$select public.celebrate('20000000-0000-4000-8000-000000000002', 'birthday', extract(year from pg_temp.today())::int - 1, 'sms')$$,
  'P0001', 'errors.notOccasion', 'only an occasion around today');
select throws_ok($$select public.celebrate('20000000-0000-4000-8000-000000000003', 'visits', 50, 'email')$$,
  'P0001', 'errors.invalidInput', 'SMS, Viber or the app only');
select lives_ok($$select public.celebrate('20000000-0000-4000-8000-000000000003', 'visits', 50, 'app')$$, 'Ko Htet is greeted in the app only');
select results_eq($$select count(*)::int from public.list_celebrations() where greeted_by = '20000000-0000-4000-8000-000000000009'$$,
  array[2], 'the list shows who greeted whom');
select pg_temp.as_user('02');
select throws_ok($$select public.celebrate('20000000-0000-4000-8000-000000000005', 'anniversary', 1, 'sms')$$,
  'P0001', 'errors.notAllowed', 'members cannot greet');

-- ---------------------------------------------------------------- the member hears about it
reset role;
select results_eq($$select (data->>'kind') || ' ' || (data->>'days') || ' ' || (data->>'path') from private.push_queue
  where kind = 'celebration' and profile_id = '20000000-0000-4000-8000-000000000002'$$,
  array['birthday 7 /member/today'], 'Ma Thiri gets a birthday push with the gift');

select * from finish();
rollback;
