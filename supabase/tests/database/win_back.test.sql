-- Win back: the owner sets a comeback offer; the front desk logs a win-back message to several lapsed
-- members at once; renewing a lapsed member with the offer marks the payment and adds free days, while a
-- member still active or an ended offer is refused; the owner sees who came back.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member),
-- -09 Ma Hnin (front desk); profiles 20000000-… alike: -02 Ma Thiri (active), -04 Aung Paing (ended),
-- -05 Su Myat.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on all functions in schema pg_temp to public;
-- Su Myat's membership ended 10 days ago too.
update public.profiles set membership_end = now() - interval '10 days' where id = '20000000-0000-4000-8000-000000000005';

set local role authenticated;

-- ---------------------------------------------------------------- the offer
select pg_temp.as_user('09');
select throws_ok($$select public.set_comeback_offer('days', 7, current_date + 30)$$, 'P0001', 'errors.notAllowed', 'the front desk cannot set the offer');
select pg_temp.as_user('01');
select throws_ok($$select public.set_comeback_offer('percent', 95, current_date + 30)$$, 'P0001', 'errors.invalidInput', 'at most 90% off');
select throws_ok($$select public.set_comeback_offer('days', 7, current_date - 1)$$, 'P0001', 'errors.offerEnded', 'an offer cannot end in the past');
select results_eq($$select comeback_kind || ' ' || comeback_value from public.set_comeback_offer('days', 7, current_date + 30)$$,
  array['days 7'], 'the owner offers 7 free days for a month');

-- ---------------------------------------------------------------- messaging several at once
select pg_temp.as_user('09');
select results_eq($$select public.log_winback(array['20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000005',
  '20000000-0000-4000-8000-000000000005']::uuid[], 'sms')$$, array[2], 'one SMS to Aung Paing and Su Myat logs a message for each');
select results_eq($$select count(*)::int from public.reminders where kind = 'winback'$$, array[2], 'both are win-back messages');
select throws_ok($$select public.log_winback(array[]::uuid[], 'sms')$$, 'P0001', 'errors.invalidInput', 'someone must be messaged');
select throws_ok($$select public.log_winback(array['20000000-0000-4000-8000-000000000004']::uuid[], 'email')$$, 'P0001', 'errors.invalidInput',
  'only by SMS or Viber');
select pg_temp.as_user('02');
select throws_ok($$select public.log_winback(array['20000000-0000-4000-8000-000000000004']::uuid[], 'sms')$$, 'P0001', null,
  'members cannot log messages');

-- ---------------------------------------------------------------- coming back
select pg_temp.as_user('09');
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 50000, 'cash', comeback => true)$$,
  'P0001', 'errors.offerNotLapsed', 'the offer is only for a membership that has ended');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000004', 1, 50000, 'cash', comeback => true)$$,
  'Aung Paing comes back with the offer');
select results_eq($$select (membership_end::date - now()::date) between 37 and 38 from public.profiles where id = '20000000-0000-4000-8000-000000000004'$$,
  array[true], 'he gets a month and 7 free days from today');
select results_eq($$select comeback from public.payments where member_id = '20000000-0000-4000-8000-000000000004' order by paid_at desc limit 1$$,
  array[true], 'the payment is marked as a comeback');

select pg_temp.as_user('01');
select lives_ok($$select public.set_comeback_offer(null, null, null)$$, 'the owner turns the offer off');
select pg_temp.as_user('09');
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000005', 1, 50000, 'cash', comeback => true)$$,
  'P0001', 'errors.offerEnded', 'without an offer it cannot be applied');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000005', 1, 50000, 'cash')$$,
  'Su Myat comes back at the normal price');

-- ---------------------------------------------------------------- the owner's numbers
select pg_temp.as_user('01');
select results_eq($$select r ->> 'messaged' || ' ' || (r ->> 'came_back') || ' ' || (r ->> 'amount') || ' ' || (r ->> 'offers')
  from public.winback_report(current_date) r$$, array['2 2 100000 1'], 'both messaged members came back, one with the offer');
select pg_temp.as_user('09');
select throws_ok($$select public.winback_report(current_date)$$, 'P0001', 'errors.notAllowed', 'the numbers are for the owner');

select * from finish();
rollback;
