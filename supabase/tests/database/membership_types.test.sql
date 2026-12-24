-- Membership types: the owner adds types with their own prices; members can read them; the front desk
-- renews with a type and the payment keeps it; a member renews in the app at the type's price and the
-- confirmed payment keeps it; a used type is taken off instead of deleted; the report shows income by type.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri, -03 Ko Htet
-- (members), -09 Ma Hnin (front desk); profiles 20000000-… alike, plus -05 Su Myat.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.type_id(n text) returns uuid language sql as $$ select id from public.membership_types where name = n $$;
create function pg_temp.proof(n int) returns text language sql as $$
  select '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002/payments/bbbbbbbb-bbbb-4bbb-8bbb-' || lpad(n::text, 12, '0') || '.jpg'
$$;
grant execute on all functions in schema pg_temp to public;
insert into storage.objects (bucket_id, name) values ('photos', pg_temp.proof(1));
delete from public.gym_pay_to;
insert into public.gym_pay_to (gym_id, method, account_name, account_no)
  values ('10000000-0000-4000-8000-000000000001', 'kbzpay', 'Power House Gym', '09 123 456 789');

set local role authenticated;

-- ---------------------------------------------------------------- the owner's types
select pg_temp.as_user('01');
select lives_ok($$insert into public.membership_types (name, note, prices)
  values ('Student', 'With a student card', '[{"months":1,"price":35000},{"months":3,"price":95000}]')$$, 'the owner adds a Student type');
select lives_ok($$insert into public.membership_types (name, prices) values ('Morning only', '[{"months":1,"price":40000}]')$$,
  'and a Morning only type');
select throws_ok($$insert into public.membership_types (name, prices) values ('Bad', '[{"months":1,"price":1},{"months":1,"price":2}]')$$,
  '23514', null, 'the same months twice is refused');
select throws_ok($$insert into public.membership_types (name, prices) values ('Bad', '[]')$$, '23514', null, 'a type needs a price');
select throws_ok($$insert into public.membership_types (name, prices) values ('Bad', '[{"months":40,"price":1}]')$$, '23514', null,
  'months go up to 36');
select throws_ok($$insert into public.membership_types (name, prices) values ('student', '[{"months":1,"price":1}]')$$, '23505', null,
  'two types cannot share a name');
select lives_ok($$update public.membership_types set prices = '[{"months":1,"price":36000},{"months":3,"price":95000}]' where name = 'Student'$$,
  'the owner changes a price');

select pg_temp.as_user('09');
select throws_ok($$insert into public.membership_types (name, prices) values ('Desk', '[{"months":1,"price":1}]')$$, '42501', null,
  'the front desk cannot add types');
select results_eq($$select count(*)::int from public.membership_types$$, array[2], 'the front desk reads them');
select pg_temp.as_user('02');
select results_eq($$select name from public.membership_types order by name$$, array['Morning only', 'Student'], 'members read them too');
select throws_ok($$select public.remove_membership_type(pg_temp.type_id('Student'))$$, 'P0001', 'errors.notAllowed', 'members cannot remove one');

-- ---------------------------------------------------------------- renewing at the counter
select pg_temp.as_user('09');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000005', 1, 36000, 'cash',
    membership_type => pg_temp.type_id('Student'))$$, 'the front desk renews Su Myat as a Student');
select results_eq($$select k.name from public.payments p join public.membership_types k on k.id = p.membership_type_id
  where p.member_id = '20000000-0000-4000-8000-000000000005' order by p.paid_at desc limit 1$$, array['Student'], 'and the payment keeps it');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000003', 1, 50000, 'cash')$$,
  'renewing without a type uses the standard prices');
select results_eq($$select membership_type_id from public.payments where member_id = '20000000-0000-4000-8000-000000000003' order by paid_at desc limit 1$$,
  array[null::uuid], 'and that payment has no type');
select throws_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000003', 1, 50000, 'cash',
    membership_type => gen_random_uuid())$$, 'P0001', 'errors.invalidInput', 'an unknown type is refused');

-- ---------------------------------------------------------------- renewing in the app
select pg_temp.as_user('02');
select throws_ok($$select public.request_renewal(6, 'kbzpay', pg_temp.proof(1), '5550001111', pg_temp.type_id('Student'))$$,
  'P0001', 'errors.invalidInput', 'only months the type sells');
select results_eq($$select amount from public.request_renewal(3, 'kbzpay', pg_temp.proof(1), '5550001111', pg_temp.type_id('Student'))$$,
  array[95000], 'Ma Thiri asks for 3 months as a Student, at the Student price');
select pg_temp.as_user('09');
select lives_ok($$select public.approve_renewal((select id from public.renewal_requests where transaction_no = '5550001111'))$$,
  'the front desk confirms it');
select results_eq($$select membership_type_id = pg_temp.type_id('Student') from public.payments where transaction_no = '5550001111'$$,
  array[true], 'the confirmed payment keeps the type');

-- ---------------------------------------------------------------- removing and the report
select pg_temp.as_user('01');
select results_eq($$select public.remove_membership_type(pg_temp.type_id('Student')) || ' ' || public.remove_membership_type(pg_temp.type_id('Morning only'))$$,
  array['archived deleted'], 'a type that was paid for is taken off, an unused one is deleted');
select results_eq($$select (e ->> 'name') || ' ' || (e ->> 'payments') || ' ' || (e ->> 'amount')
  from jsonb_array_elements(public.membership_type_report(current_date)) e where e ->> 'name' = 'Student'$$,
  array['Student 2 131000'], 'the report shows the month''s Student income');
select pg_temp.as_user('09');
select throws_ok($$select public.membership_type_report(current_date)$$, 'P0001', 'errors.notAllowed', 'the report is for the owner');

select * from finish();
rollback;
