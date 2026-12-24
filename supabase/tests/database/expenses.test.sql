-- Expense tests: the owner records costs for the gym or a branch, monthly costs are added once a month
-- by themselves (and a deleted month stays deleted), only the owner sees any of it, and the profit
-- report adds it up. Run with `npm run db:test`. Everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member),
-- -09 Ma Hnin (front desk).
create temporary table ids (k text primary key, v uuid, d date);
grant all on ids to public;
insert into ids values ('today', null, private.gym_today('10000000-0000-4000-8000-000000000001'));
insert into ids values ('month', null, date_trunc('month', private.gym_today('10000000-0000-4000-8000-000000000001'))::date);
insert into ids select 'main', id, null from public.branches where gym_id = '10000000-0000-4000-8000-000000000001' order by created_at limit 1;
insert into public.gyms (id, name, join_code) values ('10000000-0000-4000-8000-0000000000e1', 'Other Gym', 'OTHER9');
insert into ids select 'other', id, null from public.branches where gym_id = '10000000-0000-4000-8000-0000000000e1' limit 1;
create function pg_temp.v(k text) returns uuid language sql as $$ select v from ids where ids.k = v.k $$;
create function pg_temp.d(k text) returns date language sql as $$ select d from ids where ids.k = d.k $$;
grant execute on all functions in schema pg_temp to public;
select isnt((select v from ids where k = 'other'), null, 'setup: another gym with its own branch');

-- ---------------------------------------------------------------- the owner records costs
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$insert into public.expenses (category, amount, spent_on, note) values ('electricity', 180000, pg_temp.d('today'), 'December bill')$$,
  'the owner adds an expense for the whole gym');
select lives_ok($$insert into public.expenses (branch_id, category, amount, spent_on) values (pg_temp.v('main'), 'fuel', 95000, pg_temp.d('today'))$$,
  'and one for a branch');
select throws_ok($$insert into public.expenses (branch_id, category, amount, spent_on) values (pg_temp.v('other'), 'fuel', 1, pg_temp.d('today'))$$,
  'P0001', 'errors.invalidInput', 'not for another gym''s branch');
select throws_ok($$insert into public.expenses (category, amount, spent_on) values ('snacks', 1, pg_temp.d('today'))$$,
  '23514', null, 'only known categories');
select throws_ok($$insert into public.expenses (category, amount, spent_on, created_by) values ('other', 1, pg_temp.d('today'), '20000000-0000-4000-8000-000000000009')$$,
  '42501', null, 'who added it is set by the database');
select lives_ok($$update public.expenses set amount = 185000 where category = 'electricity'$$, 'the owner corrects an amount');
select results_eq($$select amount from public.expenses where category = 'electricity'$$, array[185000], 'and it changes');

-- ---------------------------------------------------------------- monthly costs
select lives_ok($$insert into public.recurring_expenses (category, amount, day, note) values ('rent', 1500000, 1, 'Shop rent')$$,
  'the owner sets up rent on the 1st of every month');
select results_eq($$select spent_on, amount, note from public.expenses where category = 'rent'$$,
  $$values (pg_temp.d('month'), 1500000, 'Shop rent')$$, 'this month''s rent is added right away, on the 1st');
select lives_ok($$insert into public.recurring_expenses (category, amount, day) values ('salary', 600000, 28)$$, 'salaries on the 28th');
select results_eq($$select count(*)::int from public.expenses where category = 'salary'$$,
  array[(extract(day from pg_temp.d('today')) >= 28)::int], 'added only once the 28th has come');
select throws_ok($$update public.expenses set recurring_id = null where category = 'rent'$$, '42501', null,
  'which monthly cost it came from is not the owner''s to change');
reset role;

select results_eq($$select private.add_due_expenses('10000000-0000-4000-8000-000000000001')$$, array[0], 'the daily run adds nothing twice');
delete from public.expenses where category = 'rent';
select results_eq($$select private.add_due_expenses('10000000-0000-4000-8000-000000000001')$$, array[0], 'a deleted month stays deleted');
-- A month later.
update public.recurring_expenses set last_month = (pg_temp.d('month') - interval '1 month')::date where category = 'rent';
select results_eq($$select private.add_due_expenses('10000000-0000-4000-8000-000000000001')$$, array[1], 'next month it comes again');

-- ---------------------------------------------------------------- nobody else sees it
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select is_empty($$select 1 from public.expenses union all select 1 from public.recurring_expenses$$, 'the front desk sees no expenses');
select throws_ok($$insert into public.expenses (category, amount, spent_on) values ('other', 1, current_date)$$, '42501', null, 'or adds any');
select throws_ok($$select public.profit_report(current_date)$$, 'P0001', 'errors.notAllowed', 'or sees the profit');
reset role;
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select is_empty($$select 1 from public.expenses$$, 'members see none');
reset role;

-- ---------------------------------------------------------------- profit
create temporary table want as select
  (select coalesce(sum(amount), 0) from public.expenses where gym_id = '10000000-0000-4000-8000-000000000001' and spent_on >= pg_temp.d('month')) as spent,
  (select coalesce(sum(amount), 0) from public.payments where gym_id = '10000000-0000-4000-8000-000000000001'
     and paid_at >= pg_temp.d('month')::timestamp at time zone 'Asia/Yangon') as income,
  (select coalesce(sum(amount), 0) from public.expenses where branch_id is null and spent_on >= pg_temp.d('month')) as shared;
grant select on want to public;
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq($$select jsonb_array_length(r->'months'), r->'months'->5->>'month' from public.profit_report(pg_temp.d('today')) r$$,
  $$values (6, to_char(pg_temp.d('today'), 'YYYY-MM'))$$, 'six months, ending with this one');
select results_eq($$select (r->'months'->5->>'income')::bigint, (r->'months'->5->>'expenses')::bigint from public.profit_report(pg_temp.d('today')) r$$,
  $$select income::bigint, spent::bigint from want$$, 'this month''s income and expenses');
select results_eq($$select string_agg(x->>'category', ',' order by ord) from public.profit_report(pg_temp.d('today')) r,
  jsonb_array_elements(r->'by_category') with ordinality as t(x, ord)$$,
  array[(select string_agg(category, ',' order by total desc, category) from (select category, sum(amount) as total from public.expenses
    where gym_id = '10000000-0000-4000-8000-000000000001' and spent_on >= pg_temp.d('month') group by category) c)],
  'expenses by category, biggest first');
select results_eq($$select (r->'months'->5->>'expenses')::bigint, (r->>'shared')::bigint from public.profit_report(pg_temp.d('today'), pg_temp.v('main')) r$$,
  $$select 95000::bigint, shared::bigint from want$$, 'for a branch: its own expenses, and the shared ones apart');
reset role;

select * from finish();
rollback;
