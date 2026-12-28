-- Paying in parts: only when the owner allows it, the desk renews with part of the price paid now; the
-- membership runs in full and the rest is owed. Payments toward it are taken until nothing is left (also
-- with the switch off), sent again offline are recorded once, count in the cash drawer, and the member
-- hears what came in and what is left. Reminders about it are logged as their own kind.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member),
-- -09 Ma Hnin (front desk); Ma Thiri's profile is 20000000-…-02.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
-- Ma Thiri's phone, so her notifications are queued.
insert into public.push_devices (token, profile_id, platform) values (repeat('f', 40), '20000000-0000-4000-8000-000000000002', 'android');
create temp table seen (what text primary key, value integer);
create temp table sold (id uuid);
grant all on seen, sold to public;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

-- ---------------------------------------------------------------- the owner's switch
select pg_temp.as_user('09');
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 2, 30000, 'cash', owed => 20000)$$,
  'P0001', 'errors.owingOff', 'paying in parts is off until the owner allows it');
select throws_ok($$select public.set_allow_owing(true)$$, 'P0001', 'errors.notAllowed', 'the front desk cannot turn it on');
select pg_temp.as_user('01');
insert into seen values ('cash', (public.cash_drawer()->>'cash_in')::int);
select results_eq($$select allow_owing from public.set_allow_owing(true)$$, array[true], 'the owner allows paying in parts');

-- ---------------------------------------------------------------- renewing with part paid
select pg_temp.as_user('09');
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 2, 0, 'cash', owed => 50000)$$,
  'P0001', 'errors.invalidInput', 'something must be paid now');
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 2, 30000, 'cash', owed => -1)$$,
  'P0001', 'errors.invalidInput', 'owed cannot be less than nothing');
insert into seen select 'end', extract(epoch from membership_end)::int from public.profiles where id = '20000000-0000-4000-8000-000000000002';
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 2, 30000, 'cash', owed => 20000)$$,
  'the desk renews 2 months with 30,000 paid and 20,000 owed');
insert into sold select id from public.payments where member_id = '20000000-0000-4000-8000-000000000002' and owed > 0;
select results_eq($$select amount || ' ' || owed || ' ' || months from public.payments where id = (select id from sold)$$,
  array['30000 20000 2'], 'the renewal keeps what was paid and what is owed');
select ok((select membership_end > now() + interval '55 days' from public.profiles where id = '20000000-0000-4000-8000-000000000002'),
  'the membership runs the full 2 months');

-- ---------------------------------------------------------------- paying toward it
select throws_ok($$select public.pay_owed((select id from sold), 25000, 'cash')$$, 'P0001', 'errors.owedTooMuch', 'not more than is left');
select throws_ok($$select public.pay_owed((select id from sold), 0, 'cash')$$, 'P0001', 'errors.invalidInput', 'something must be paid');
select results_eq($$select public.pay_owed((select id from sold), 5000, 'cash', request_id => '70000000-0000-4000-8000-000000000001')$$,
  array[15000], 'the desk takes 5,000 toward it: 15,000 left');
select results_eq($$select public.pay_owed((select id from sold), 5000, 'cash', request_id => '70000000-0000-4000-8000-000000000001')$$,
  array[15000], 'sent again from the phone: nothing more is taken');
select results_eq($$select count(*)::int || ' ' || bool_and(months is null and pt_sessions is null) from public.payments where pays_off = (select id from sold)$$,
  array['1 true'], 'it is its own payment, with no months or training');
select results_eq($$select extract(epoch from membership_end)::int > (select value from seen where what = 'end') from public.profiles where id = '20000000-0000-4000-8000-000000000002'$$,
  array[true], 'the membership was moved by the renewal only');

select pg_temp.as_user('02');
select results_eq($$select count(*)::int from public.payments where pays_off is not null$$, array[1], 'the member sees their payment toward it');
select throws_ok($$select public.pay_owed((select id from sold), 1000, 'cash')$$, 'P0001', 'errors.notAllowed', 'members cannot record payments');

select pg_temp.as_user('01');
select results_eq($$select (public.cash_drawer()->>'cash_in')::int - (select value from seen where what = 'cash')$$,
  array[35000], 'the cash drawer holds what was paid now and the part paid later');
select lives_ok($$select public.set_allow_owing(false)$$, 'the owner turns paying in parts off');
select pg_temp.as_user('09');
select results_eq($$select public.pay_owed((select id from sold), 15000, 'kbzpay', transaction_no => '0100 1234 5678')$$,
  array[0], 'what is owed can still be paid with it off');
select throws_ok($$select public.pay_owed((select id from sold), 1000, 'cash')$$, 'P0001', 'errors.owedPaid', 'nothing is left to pay');

-- ---------------------------------------------------------------- reminders
select results_eq($$select kind from public.log_reminder('20000000-0000-4000-8000-000000000002', 'sms', 'owed')$$, array['owed'],
  'a reminder about what is owed is logged as such');
select throws_ok($$select public.log_reminder('20000000-0000-4000-8000-000000000002', 'sms', 'winback')$$, 'P0001', 'errors.invalidInput',
  'win-back messages are logged their own way');

-- ---------------------------------------------------------------- the member hears about it
reset role;
select results_eq($$select data->>'owed' from private.push_queue where kind = 'renewed' and data ? 'owed' and profile_id = '20000000-0000-4000-8000-000000000002'$$,
  array['20000'], 'the renewal message says what is still owed');
select results_eq($$select string_agg((data->>'amount') || '/' || (data->>'left'), ', ' order by (data->>'left')::int desc)
  from private.push_queue where kind = 'owedPaid' and profile_id = '20000000-0000-4000-8000-000000000002'$$,
  array['5000/15000, 15000/0'], 'each payment toward it says what came in and what is left');

select * from finish();
rollback;
