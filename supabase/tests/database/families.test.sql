-- Family memberships: the owner sets family prices; the front desk puts members in a family with a payer
-- and renews them together (one payment, everyone ends on the same day, everyone gets the renewed push);
-- members cannot change families and see only their own.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member),
-- -09 Ma Hnin (front desk); profiles 20000000-…-02 Ma Thiri, -03 Ko Htet, -05 Su Myat.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.family() returns uuid language sql as $$
  select family_id from public.profiles where id = '20000000-0000-4000-8000-000000000002'
$$;
-- Phones for Ma Thiri and Ko Htet, so their notifications are queued.
insert into public.push_devices (token, profile_id, platform) values
  (repeat('c', 40), '20000000-0000-4000-8000-000000000002', 'android'),
  (repeat('d', 40), '20000000-0000-4000-8000-000000000003', 'android');
-- Ko Htet's membership runs longer than Ma Thiri's: the family renews from his last day.
update public.profiles set membership_end = now() + interval '20 days' where id = '20000000-0000-4000-8000-000000000003';
update public.profiles set membership_end = now() + interval '5 days' where id = '20000000-0000-4000-8000-000000000002';
create temp table kept (k text, v timestamptz);
insert into kept select 'htet', membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000003';
grant all on kept to public;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

-- ---------------------------------------------------------------- family prices
select pg_temp.as_user('09');
select throws_ok($$select public.set_family_pricing('[{"people":2,"months":1,"price":90000}]')$$, 'P0001', 'errors.notAllowed',
  'the desk cannot set family prices');
select pg_temp.as_user('01');
select throws_ok($$select public.set_family_pricing('[{"people":6,"months":1,"price":90000}]')$$, 'P0001', 'errors.invalidInput',
  'families are 2 to 5 people');
select throws_ok($$select public.set_family_pricing('[{"people":2,"months":1,"price":90000},{"people":2,"months":1,"price":80000}]')$$,
  'P0001', 'errors.familyPriceTwice', 'one price per people and months');
select results_eq($$select jsonb_array_length(family_pricing) from public.set_family_pricing(
  '[{"people":3,"months":1,"price":130000},{"people":2,"months":1,"price":90000}]')$$, array[2], 'the owner sets two family prices');
select results_eq($$select family_pricing -> 0 ->> 'people' from public.gyms where id = '10000000-0000-4000-8000-000000000001'$$,
  array['2'], '... kept in order, 2 people first');

-- ---------------------------------------------------------------- making a family
select pg_temp.as_user('02');
select throws_ok($$select public.save_family(null, 'Us', array['20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003']::uuid[],
  '20000000-0000-4000-8000-000000000002')$$, 'P0001', 'errors.notAllowed', 'members cannot make families');
select throws_ok($$update public.profiles set family_id = gen_random_uuid() where id = '20000000-0000-4000-8000-000000000002'$$,
  'P0001', 'errors.notAllowed', 'members cannot change their family');
select pg_temp.as_user('09');
select throws_ok($$select public.save_family(null, 'Alone', array['20000000-0000-4000-8000-000000000002']::uuid[],
  '20000000-0000-4000-8000-000000000002')$$, 'P0001', 'errors.familySize', 'a family has at least 2 people');
select throws_ok($$select public.save_family(null, 'Us', array['20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003']::uuid[],
  '20000000-0000-4000-8000-000000000005')$$, 'P0001', 'errors.invalidInput', 'the payer is in the family');
select results_eq($$select name from public.save_family(null, ' Thiri & Htet ', array['20000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000003']::uuid[], '20000000-0000-4000-8000-000000000002')$$, array['Thiri & Htet'],
  'the desk makes a family of Ma Thiri (pays) and Ko Htet');
select results_eq($$select count(*)::int from public.profiles where family_id = pg_temp.family()$$, array[2], 'both are in it');
select throws_ok($$select public.save_family(null, 'Other', array['20000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000005']::uuid[],
  '20000000-0000-4000-8000-000000000005')$$, 'P0001', 'errors.inFamily', 'a member is in one family only');

-- ---------------------------------------------------------------- who sees it
select pg_temp.as_user('02');
select results_eq($$select string_agg(name || ':' || payer || ':' || me, ',') from public.my_family()$$,
  array['Ma Thiri:true:true,Ko Htet:false:false'], 'Ma Thiri sees her family, that she pays');
select results_eq($$select count(*)::int from public.families$$, array[0], 'members do not read the families table');

-- ---------------------------------------------------------------- renewing together
select pg_temp.as_user('09');
select throws_ok($$select public.renew_family(pg_temp.family(), 1, 90000, 'cash', owed => 10000)$$, 'P0001', 'errors.owingOff',
  'paying in parts needs the owner''s switch');
select results_eq($$select amount || ' ' || months || ' ' || family_size || ' ' || (member_id = '20000000-0000-4000-8000-000000000002')
  from public.renew_family(pg_temp.family(), 1, 90000, 'kbzpay', transaction_no => 'FAM-1', request_id => '40000000-0000-4000-8000-0000000000f1')$$,
  array['90000 1 2 true'], 'the desk renews the family: one payment of 90,000 by Ma Thiri, for 2 people');
select results_eq($$select count(distinct membership_end)::int from public.profiles where family_id = pg_temp.family()$$, array[1],
  'both end on the same day');
select results_eq($$select (membership_end = (select v from kept) + interval '1 month')::text from public.profiles
  where id = '20000000-0000-4000-8000-000000000002'$$, array['true'], '... a month after Ko Htet''s last day (nobody loses days)');
select results_eq($$select count(*)::int from (select public.renew_family(pg_temp.family(), 1, 90000, 'kbzpay', transaction_no => 'FAM-1',
  request_id => '40000000-0000-4000-8000-0000000000f1')) x$$, array[1], 'sent again offline (same request)');
select results_eq($$select count(*)::int from public.payments where family_id = pg_temp.family()$$, array[1], '... it is recorded once');
reset role;
select results_eq($$select string_agg(distinct kind, ',') || ' ' || count(distinct profile_id) from private.push_queue
  where profile_id in ('20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003')$$,
  array['renewed 2'], 'both get the renewed push');
set local role authenticated;
select pg_temp.as_user('09');

-- ---------------------------------------------------------------- changing and breaking up
select results_eq($$select payer_id = '20000000-0000-4000-8000-000000000005' from public.save_family(pg_temp.family(), 'Three of us',
  array['20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000005']::uuid[],
  '20000000-0000-4000-8000-000000000005')$$, array[true], 'the desk adds Su Myat and makes her the payer');
select lives_ok($$select public.save_family(pg_temp.family(), 'Two again',
  array['20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000005']::uuid[], '20000000-0000-4000-8000-000000000005')$$,
  'the desk takes Ko Htet out');
select results_eq($$select family_id is null from public.profiles where id = '20000000-0000-4000-8000-000000000003'$$, array[true],
  '... and he is on his own again');
select lives_ok($$select public.delete_family(pg_temp.family())$$, 'the desk breaks the family up');
select results_eq($$select count(*)::int from public.payments where family_size = 2 and family_id is null
  and member_id = '20000000-0000-4000-8000-000000000002'$$, array[1], 'its payment stays, as a family of 2');

select * from finish();
rollback;
