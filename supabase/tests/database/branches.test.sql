-- Branch tests: the first branch, adding branches (Big gym plan only), home branches, where
-- check-ins and payments count, a check-in code per branch, the report per branch and removing a
-- branch. Run with `npm run db:test`. Everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- Ids from seed.sql: gym 10000000-…-01 Power House Gym; accounts 30000000-…-01 Ko Zaw (owner),
-- -02 Ma Thiri, -03 Ko Htet, -09 Ma Hnin (front desk); profiles 20000000-… with the same endings.
create temporary table ids (k text primary key, v uuid);
grant all on ids to public;
insert into ids select 'main', id from public.branches where gym_id = '10000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------- every gym has a first branch
select results_eq($$select count(*)::int from public.branches where gym_id = '10000000-0000-4000-8000-000000000001'$$,
  array[1], 'the gym has one branch');
select results_eq($$select name || ' / ' || address from public.branches where gym_id = '10000000-0000-4000-8000-000000000001'$$,
  array['Power House Gym / Bahan, Yangon'], 'named after the gym, with its address');
select is_empty($$select 1 from public.profiles where gym_id = '10000000-0000-4000-8000-000000000001' and role <> 'owner' and branch_id is distinct from (select v from ids where k = 'main')$$,
  'members and staff are at the first branch');
select results_eq($$select branch_id is null from public.profiles where id = '20000000-0000-4000-8000-000000000001'$$,
  array[true], 'the owner has no home branch');
select is_empty($$select 1 from public.check_ins where branch_id is null union all select 1 from public.payments where branch_id is null$$,
  'every visit and payment has a branch');
select results_eq($$select count(*)::int from public.gym_checkin_codes where branch_id = (select v from ids where k = 'main')$$,
  array[1], 'the branch has the check-in code');

-- ---------------------------------------------------------------- adding a branch
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$select public.add_branch('Sanchaung')$$, 'P0001', 'errors.branchesNeedPlan',
  'a second branch needs the Big gym plan');
reset role;
update public.gyms set plan = 'multi' where id = '10000000-0000-4000-8000-000000000001';

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$select public.add_branch('  ')$$, 'P0001', 'errors.required', 'a branch needs a name');
insert into ids select 'san', id from public.add_branch(' Sanchaung ', 'Sanchaung, Yangon', '09 777 111 222');
select results_eq($$select name from public.branches where id = (select v from ids where k = 'san')$$, array['Sanchaung'],
  'on the Big gym plan the owner adds a branch');
select results_eq($$select count(*)::int from public.gym_checkin_codes where branch_id = (select v from ids where k = 'san')$$,
  array[1], 'the new branch gets its own check-in code');
select lives_ok($$select public.update_branch((select v from ids where k = 'san'), 'Sanchaung branch', 'Sanchaung', '')$$,
  'the owner renames a branch');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok($$select public.add_branch('Hlaing')$$, 'P0001', 'errors.notAllowed', 'front-desk staff cannot add branches');
select throws_ok($$select public.update_branch((select v from ids where k = 'san'), 'X')$$, 'P0001', 'errors.notAllowed',
  'front-desk staff cannot rename branches');
select throws_ok($$select public.rotate_checkin_code((select v from ids where k = 'san'))$$, 'P0001', 'errors.notAllowed',
  'front-desk staff cannot change a branch''s code');
select throws_ok($$insert into public.branches (gym_id, name) values ('10000000-0000-4000-8000-000000000001', 'Sneaky')$$,
  '42501', null, 'nobody adds branches directly');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq($$select count(*)::int from public.branches$$, array[2], 'members see their gym''s branches');
select throws_ok($$update public.profiles set branch_id = (select v from ids where k = 'san') where id = '20000000-0000-4000-8000-000000000002'$$,
  'P0001', 'errors.notAllowed', 'members cannot move themselves to another branch');
reset role;

-- ---------------------------------------------------------------- home branches
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select lives_ok($$update public.profiles set branch_id = (select v from ids where k = 'san') where id = '20000000-0000-4000-8000-000000000002'$$,
  'the front desk moves a member to another branch');
insert into public.profiles (gym_id, role, name, phone) values ('10000000-0000-4000-8000-000000000001', 'member', 'Hnin Si', '09 555 000 111');
select results_eq($$select branch_id = (select v from ids where k = 'main') from public.profiles where name = 'Hnin Si'$$,
  array[true], 'a member the front desk adds starts at the front desk''s branch');
reset role;

-- Another gym, for a branch that isn't ours.
insert into public.gyms (id, name, join_code) values ('10000000-0000-4000-8000-0000000000f1', 'Other Gym', 'OTHER1');
insert into ids select 'other', id from public.branches where gym_id = '10000000-0000-4000-8000-0000000000f1';
select results_eq($$select count(*)::int from public.gym_checkin_codes where gym_id = '10000000-0000-4000-8000-0000000000f1'$$,
  array[1], 'a new gym gets its first branch and its code');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$update public.profiles set branch_id = (select v from ids where k = 'other') where id = '20000000-0000-4000-8000-000000000003'$$,
  'P0001', 'errors.notAllowed', 'a member cannot be put in another gym''s branch');
select lives_ok($$update public.profiles set branch_id = (select v from ids where k = 'san') where id = '20000000-0000-4000-8000-000000000009'$$,
  'the owner moves a front-desk person to another branch');
select lives_ok($$update public.profiles set branch_id = (select v from ids where k = 'san') where id = '20000000-0000-4000-8000-000000000001'$$,
  'the owner may set a branch on themselves');
reset role;
select results_eq($$select branch_id is null from public.profiles where id = '20000000-0000-4000-8000-000000000001'$$,
  array[true], '…but owners stay without a home branch');

-- ---------------------------------------------------------------- where payments and visits count
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select public.renew_membership('20000000-0000-4000-8000-000000000003', 1, 50000, 'cash');
reset role;
select results_eq($$select branch_id = (select v from ids where k = 'san') from public.payments where member_id = '20000000-0000-4000-8000-000000000003' order by paid_at desc limit 1$$,
  array[true], 'a payment the front desk records counts at their branch');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select public.renew_membership('20000000-0000-4000-8000-000000000002', 1, 60000, 'cash');
select public.renew_membership('20000000-0000-4000-8000-000000000004', 1, 70000, 'cash', at_branch => (select v from ids where k = 'san'));
reset role;
select results_eq($$select branch_id = (select v from ids where k = 'san') from public.payments where member_id = '20000000-0000-4000-8000-000000000002' order by paid_at desc limit 1$$,
  array[true], 'the owner''s payment counts at the member''s home branch');
select results_eq($$select branch_id = (select v from ids where k = 'san') from public.payments where member_id = '20000000-0000-4000-8000-000000000004' order by paid_at desc limit 1$$,
  array[true], '…or at the branch the owner chose');

-- Ko Htet scans the Sanchaung QR.
delete from public.check_ins where member_id = '20000000-0000-4000-8000-000000000003' and (at at time zone 'Asia/Yangon')::date = (now() at time zone 'Asia/Yangon')::date;
update public.gym_checkin_codes set code = 'SANCHAUN' where branch_id = (select v from ids where k = 'san');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq($$select branch_id = (select v from ids where k = 'san') from public.check_in('sanchaun')$$, array[true],
  'a QR check-in counts at the branch of the code');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select isnt(public.rotate_checkin_code((select v from ids where k = 'san')), 'SANCHAUN', 'the owner changes one branch''s code');
select results_eq($$select (public.gym_report(current_date, (select v from ids where k = 'san')) ->> 'income')::int$$,
  array[180000], 'the report for one branch counts that branch''s payments');
select ok((public.gym_report(current_date) ->> 'income')::int >= 180000, 'the report for the whole gym counts every branch');
select ok((public.gym_report(current_date, (select v from ids where k = 'main')) ->> 'income')::int < (public.gym_report(current_date) ->> 'income')::int,
  'the first branch''s report leaves out Sanchaung');

-- ---------------------------------------------------------------- removing a branch
select throws_ok($$select public.remove_branch((select v from ids where k = 'san'), (select v from ids where k = 'san'))$$,
  'P0001', 'errors.notAllowed', 'a branch cannot move into itself');
select throws_ok($$select public.remove_branch((select v from ids where k = 'san'), (select v from ids where k = 'other'))$$,
  'P0001', 'errors.notAllowed', 'nor into another gym''s branch');
select lives_ok($$select public.remove_branch((select v from ids where k = 'san'), (select v from ids where k = 'main'))$$,
  'the owner removes a branch, moving everything to another');
reset role;
select is_empty($$select 1 from public.profiles where gym_id = '10000000-0000-4000-8000-000000000001' and role <> 'owner' and branch_id is distinct from (select v from ids where k = 'main')$$,
  'its members and staff moved');
select is_empty($$select 1 from public.payments where gym_id = '10000000-0000-4000-8000-000000000001' and branch_id is distinct from (select v from ids where k = 'main')$$,
  'its payments moved, so the gym''s totals stay the same');

-- A locked gym can't add branches.
update public.gyms set paid_until = now() - interval '30 days' where id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$select public.add_branch('Hlaing')$$, 'P0001', 'errors.gymLocked', 'a read-only gym cannot add branches');
reset role;

select * from finish();
rollback;
