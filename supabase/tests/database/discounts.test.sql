-- Discounts and promo codes: only the owner makes them (a code is kept in capitals and can't be used
-- twice); members see only discounts without a code and check a code in the app; the desk renews with a
-- discount (not with the comeback offer, not after it ended, not past its limit); an in-app renewal takes
-- the code's discount, or the best one with no code, and the payment keeps it when the desk confirms;
-- the owner sees uses and what was given; stopping ends it, and one never used is deleted.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- Ids from seed.sql: accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri, -03 Ko Htet, -04 Aung Paing
-- (expired), -09 Ma Hnin (front desk); profiles 20000000-… alike.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.member(n text) returns uuid language sql as $$ select ('20000000-0000-4000-8000-0000000000' || n)::uuid $$;
create function pg_temp.today() returns date language sql security definer as $$
  select private.gym_today('10000000-0000-4000-8000-000000000001')
$$;
create function pg_temp.disc(n text) returns uuid language sql security definer as $$ select id from public.discounts where name = n $$;
create function pg_temp.proof(who text, k int) returns text language sql as $$
  select '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-0000000000' || who || '/payments/bbbbbbbb-aaaa-4aaa-8aaa-' || lpad(k::text, 12, '0') || '.jpg'
$$;
create function pg_temp.price() returns integer language sql security definer as $$
  select private.gym_price('10000000-0000-4000-8000-000000000001', 1)
$$;
create function pg_temp.pending(who text) returns text language sql security definer as $$
  select amount || ' ' || discount_off from public.renewal_requests where member_id = pg_temp.member(who) and status = 'pending'
$$;
grant execute on all functions in schema pg_temp to public;
insert into storage.objects (bucket_id, name) values ('photos', pg_temp.proof('02', 1)), ('photos', pg_temp.proof('03', 2));
insert into public.gym_pay_to (gym_id, method, account_name, account_no)
  values ('10000000-0000-4000-8000-000000000001', 'kbzpay', 'Power House Gym', '09 123 456 789')
  on conflict do nothing;
set local role authenticated;

-- ---------------------------------------------------------------- making them
select pg_temp.as_user('09');
select throws_ok($$select public.save_discount(null, 'Desk deal', null, 'percent', 10, pg_temp.today(), pg_temp.today() + 5)$$,
  'P0001', 'errors.notAllowed', 'only the owner makes discounts');

select pg_temp.as_user('01');
select is((select code from public.save_discount(null, 'New Year', ' newyear ', 'percent', 20, pg_temp.today(), pg_temp.today() + 10, 2)),
  'NEWYEAR', 'a code is kept in capitals');
select throws_ok($$select public.save_discount(null, 'Again', 'NewYear', 'amount', 5000, pg_temp.today(), pg_temp.today() + 10)$$,
  'P0001', 'errors.discountCodeTaken', 'two discounts cannot share a code');
select throws_ok($$select public.save_discount(null, 'Too much', null, 'percent', 95, pg_temp.today(), pg_temp.today() + 10)$$,
  'P0001', 'errors.invalidInput', 'at most 90% off');
select throws_ok($$select public.save_discount(null, 'Bad code', 'NEW YEAR', 'percent', 10, pg_temp.today(), pg_temp.today() + 10)$$,
  'P0001', 'errors.invalidInput', 'a code is letters and digits');
select lives_ok($$select public.save_discount(null, 'Thingyan', null, 'amount', 5000, pg_temp.today(), pg_temp.today() + 10)$$,
  'a discount for everyone, no code');
select lives_ok($$select public.save_discount(null, 'Later', null, 'percent', 50, pg_temp.today() + 20, pg_temp.today() + 30)$$,
  'one that starts later');

-- ---------------------------------------------------------------- members
select pg_temp.as_user('02');
select is((select string_agg(name, ', ' order by name) from public.discounts), 'Later, Thingyan', 'members see only discounts without a code');
select is((select public.check_discount_code('newyear') ->> 'name'), 'New Year', 'a member checks a code');
select throws_ok($$select public.check_discount_code('NOPE')$$, 'P0001', 'errors.discountCode', 'an unknown code');

-- ---------------------------------------------------------------- at the counter
select pg_temp.as_user('09');
select throws_ok($$select public.renew_membership(pg_temp.member('04'), 1, 40000, 'cash', comeback => true, discount => pg_temp.disc('Thingyan'), discount_off => 5000)$$,
  'P0001', 'errors.oneDiscount', 'not with the comeback offer');
select throws_ok($$select public.renew_membership(pg_temp.member('03'), 1, 40000, 'cash', discount => pg_temp.disc('Later'), discount_off => 20000)$$,
  'P0001', 'errors.discountEnded', 'not before it starts');
select throws_ok($$select public.renew_membership(pg_temp.member('03'), 1, 40000, 'cash', discount => pg_temp.disc('Thingyan'))$$,
  'P0001', 'errors.invalidInput', 'what came off is needed');
select lives_ok($$select public.renew_membership(pg_temp.member('03'), 1, 40000, 'cash', discount => pg_temp.disc('New Year'), discount_off => 10000)$$,
  'the desk renews Ko Htet with New Year');

-- ---------------------------------------------------------------- in the app
select pg_temp.as_user('02');
select lives_ok($$select public.request_renewal(1, 'kbzpay', pg_temp.proof('02', 1), '5555500001', discount_code => 'NewYear')$$,
  'Ma Thiri renews in the app with the code');
select is(pg_temp.pending('02'), (pg_temp.price() - round(pg_temp.price() * 0.2)::integer) || ' ' || round(pg_temp.price() * 0.2)::integer,
  'she pays 20% less');
select pg_temp.as_user('03');
select throws_ok($$select public.request_renewal(1, 'kbzpay', pg_temp.proof('03', 2), '5555500002', discount_code => 'NEWYEAR')$$,
  'P0001', 'errors.discountUsedUp', 'two uses: the third is refused');
select lives_ok($$select public.request_renewal(1, 'kbzpay', pg_temp.proof('03', 2), '5555500002')$$, 'without a code');
select is(pg_temp.pending('03'), (pg_temp.price() - 5000) || ' 5000', 'he gets the discount that needs no code');

select pg_temp.as_user('09');
select lives_ok($$select public.approve_renewal((select id from public.renewal_requests where member_id = pg_temp.member('02') and status = 'pending'))$$,
  'the desk confirms hers');

-- ---------------------------------------------------------------- the owner's numbers, stopping
select pg_temp.as_user('01');
select is((select uses || ' ' || given from public.discount_stats() where discount_id = pg_temp.disc('New Year')),
  '2 ' || (10000 + round(pg_temp.price() * 0.2)::integer), 'New Year: used twice, and what it gave');
select is((select public.stop_discount(pg_temp.disc('Later'))) || ' ' || (select public.stop_discount(pg_temp.disc('New Year'))),
  'deleted stopped', 'one never used is deleted; a used one is stopped and kept');
select throws_ok($$select public.renew_membership(pg_temp.member('03'), 1, 40000, 'cash', discount => pg_temp.disc('New Year'), discount_off => 10000)$$,
  'P0001', 'errors.discountEnded', 'a stopped discount cannot be used');

select * from finish();
rollback;
