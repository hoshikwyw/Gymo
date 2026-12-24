-- Daily cash close tests: the front desk counts without seeing what to expect; the close takes the
-- branch's cash payments not taken yet, minus what was paid out of the drawer (added as expenses); the
-- next shift starts with what was left; a late payment goes into the next close; a count that does not
-- match tells the owner. Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member),
-- -09 Ma Hnin (front desk); profiles 20000000-… alike, plus -06 Nay Lin.
create temporary table ids (k text primary key, v uuid);
grant all on ids to public;
insert into ids values ('r1', gen_random_uuid()), ('r2', gen_random_uuid());
create function pg_temp.v(k text) returns uuid language sql as $$ select v from ids where ids.k = v.k $$;
create temporary table seen (k text primary key, n integer);
grant all on seen to public;
create function pg_temp.n(k text) returns integer language sql as $$ select n from seen where seen.k = n.k $$;
grant execute on all functions in schema pg_temp to public;
-- The owner's phone, so a push can be queued for them.
insert into public.push_devices (token, profile_id, platform) values (repeat('c', 40), '20000000-0000-4000-8000-000000000001', 'android');

create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on all functions in schema pg_temp to public;

set local role authenticated;

-- ---------------------------------------------------------------- the drawer before the first close
select pg_temp.as_user('09');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000006', 1, 50000, 'cash')$$, 'the front desk takes 50,000 Ks cash');
select ok(not (public.cash_drawer() ? 'cash_in'), 'the front desk does not see what the drawer should hold');
select is((public.cash_drawer()->>'closed_before')::boolean, false, 'and that it was never closed');

select pg_temp.as_user('01');
insert into seen select 'cash', (public.cash_drawer()->>'cash_in')::int;
insert into seen select 'count', (public.cash_drawer()->>'payments')::int;
select ok(pg_temp.n('cash') >= 50000, 'the owner sees the cash taken today');

-- ---------------------------------------------------------------- the first close: 1,000 Ks short
select pg_temp.as_user('09');
select lives_ok(format($$select public.close_cash(null, %s, 0, '[{"category": "water", "amount": 2000, "note": "Drinking water"}]', 'Busy day', pg_temp.v('r1'))$$,
  pg_temp.n('cash') - 3000), 'the front desk closes the drawer, with 2,000 Ks paid out for water');
select results_eq($$select expected, difference, paid_out, opening from public.cash_closes where request_id = pg_temp.v('r1')$$,
  $$select pg_temp.n('cash') - 2000, -1000, 2000, 0$$, 'expected is the cash taken minus what was paid out: 1,000 Ks short');
select results_eq($$select payments from public.cash_closes where request_id = pg_temp.v('r1')$$,
  $$select pg_temp.n('count')$$, 'it took the payments');
select lives_ok(format($$select public.close_cash(null, %s, 0, '[{"category": "water", "amount": 2000}]', '', pg_temp.v('r1'))$$, pg_temp.n('cash') - 3000),
  'sending it again is fine');
select results_eq($$select count(*)::int from public.cash_closes$$, array[1], 'and closes once');
select is((public.cash_drawer()->>'last_by'), 'Ma Hnin', 'the desk sees who closed last');

select pg_temp.as_user('01');
select results_eq($$select category, amount, created_by from public.expenses where cash_close_id = (select id from public.cash_closes where request_id = pg_temp.v('r1'))$$,
  $$values ('water'::text, 2000, '20000000-0000-4000-8000-000000000009'::uuid)$$, 'what was paid out is an expense, by the front desk');
select results_eq($$select (public.cash_drawer()->>'opening')::int, (public.cash_drawer()->>'cash_in')::int$$,
  $$select pg_temp.n('cash') - 3000, 0$$, 'the next shift starts with what was left in the drawer');

-- ---------------------------------------------------------------- a late payment and the second close
select pg_temp.as_user('09');
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000006', 1, 50000, 'cash', happened_at => now() - interval '1 minute')$$,
  'a cash renewal saved offline comes in late, dated before the close');
select pg_temp.as_user('01');
select is((public.cash_drawer()->>'cash_in')::int, 50000, 'it goes into the next close');
select pg_temp.as_user('09');
select lives_ok(format($$select public.close_cash(null, %s, 40000, '[]', '', pg_temp.v('r2'))$$, pg_temp.n('cash') - 3000 + 50000),
  'the next close matches, and 40,000 Ks go to the owner');
select results_eq($$select difference, counted - taken from public.cash_closes where request_id = pg_temp.v('r2')$$,
  $$select 0, pg_temp.n('cash') - 3000 + 10000$$, 'no difference; the rest stays in the drawer');

-- ---------------------------------------------------------------- who sees what, and what is refused
select results_eq($$select count(*)::int from public.cash_closes$$, array[2], 'the front desk sees the closes they did');
select throws_ok($$select public.close_cash(null, 1000, 2000)$$, 'P0001', 'errors.invalidInput', 'taking out more than was counted is refused');
select throws_ok($$select public.close_cash(null, 1000, 0, '[{"category": "snacks", "amount": 500}]')$$, 'P0001', 'errors.invalidInput', 'and an unknown expense category');
select throws_ok($$insert into public.cash_closes (gym_id, branch_id, opened_at, opening, cash_in, payments, expected, counted)
  values ('10000000-0000-4000-8000-000000000001', (select id from public.branches limit 1), now(), 0, 0, 0, 0, 0)$$,
  '42501', null, 'nobody writes a close directly');
select pg_temp.as_user('02');
select throws_ok($$select public.close_cash(null, 1000)$$, 'P0001', 'errors.notAllowed', 'a member cannot close the drawer');

reset role;
select results_eq($$select kind, count(*)::int from private.push_queue where profile_id = '20000000-0000-4000-8000-000000000001' and kind like 'cash%' group by kind$$,
  $$values ('cashShort'::text, 1)$$, 'the owner is told once, about the short count');

select * from finish();
rollback;
