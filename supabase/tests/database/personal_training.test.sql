-- Personal training tests: the owner's packs, the front desk selling one (a payment that doesn't extend
-- the membership), ticking sessions off and undoing, used-up and expired packs, who can see what, and
-- the owner's coach report. Run with `npm run db:test`. Everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri,
-- -03 Ko Htet, -09 Ma Hnin (front desk); profiles 20000000-… alike.
insert into public.pt_packages (id, gym_id, name, sessions, price, days) values
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '10 sessions', 10, 250000, 60),
  ('70000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20 sessions', 20, 450000, 120),
  ('70000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Single session', 1, 30000, null)
on conflict (id) do nothing;
create temporary table ids (k text primary key, v uuid, d date);
grant all on ids to public;
insert into ids values ('today', null, private.gym_today('10000000-0000-4000-8000-000000000001'));
create function pg_temp.v(k text) returns uuid language sql as $$ select v from ids where ids.k = v.k $$;
create function pg_temp.today() returns date language sql as $$ select d from ids where k = 'today' $$;
grant execute on all functions in schema pg_temp to public;
create temporary table before_end as select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000002';
delete from private.push_queue;
insert into public.push_devices (token, profile_id, platform, lang)
  values ('thiri-phone-token-00000000000', '20000000-0000-4000-8000-000000000002', 'android', 'en');

-- ---------------------------------------------------------------- selling
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select lives_ok($$insert into ids select 'ten', id, ends_on from public.sell_pt_pack('20000000-0000-4000-8000-000000000002',
  '70000000-0000-4000-8000-000000000001', 'cash', ' Ko Zaw ')$$, 'the front desk sells a pack');
select results_eq($$select name || ' ' || coach || ' ' || sessions || ' ' || used || ' ' || price from public.pt_packs where id = pg_temp.v('ten')$$,
  array['10 sessions Ko Zaw 10 0 250000'], 'it copies the pack, with the coach');
select is((select d from ids where k = 'ten'), pg_temp.today() + 59, 'a 60-day pack can be used until day 60');
select lives_ok($$insert into ids select 'one', id, null from public.sell_pt_pack('20000000-0000-4000-8000-000000000002',
  '70000000-0000-4000-8000-000000000003', 'kbzpay', 'Ma Hnin', 25000, null, '0100 3984 0217')$$, 'a wallet sale with a lower price');
select throws_ok($$select public.sell_pt_pack('20000000-0000-4000-8000-000000000003', '70000000-0000-4000-8000-000000000003',
  'kbzpay', '', null, null, '01003984 0217')$$, 'P0001', 'errors.transactionUsed', 'a transaction number used before is caught');
select lives_ok($$select public.sell_pt_pack('20000000-0000-4000-8000-000000000003', '70000000-0000-4000-8000-000000000003',
  'kbzpay', '', null, null, '01003984 0217', true)$$, 'unless the front desk says it is right');
select throws_ok($$select public.sell_pt_pack('20000000-0000-4000-8000-000000000002', gen_random_uuid(), 'cash')$$,
  'P0001', 'errors.notFound', 'only the gym''s own packs');
reset role;

select results_eq($$select amount || ' ' || coalesce(months::text, '-') || ' ' || pt_sessions from public.payments p
  join public.pt_packs k on k.payment_id = p.id where k.id in (pg_temp.v('ten'), pg_temp.v('one')) order by amount$$,
  array['25000 - 1', '250000 - 10'], 'each sale is a payment for sessions, not months');
select is((select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000002'),
  (select membership_end from before_end), 'the membership is not extended');
select is_empty($$select 1 from private.push_queue where kind = 'renewed'$$, 'and no "renewed" push');
select throws_ok($$insert into public.payments (gym_id, amount, method, months, pt_sessions)
  values ('10000000-0000-4000-8000-000000000001', 1, 'cash', 1, 1)$$, '23514', null, 'a payment is for months or sessions, not both');

-- ---------------------------------------------------------------- sessions
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select results_eq($$select used from public.use_pt_session(pg_temp.v('ten'))$$, array[1], 'a session is ticked off');
select results_eq($$select coach from public.pt_sessions where pack_id = pg_temp.v('ten')$$, array['Ko Zaw'], 'with the pack''s coach');
select results_eq($$select used from public.use_pt_session(pg_temp.v('ten'), 'Ma Hnin')$$, array[2], 'another, with a stand-in coach');
select throws_ok($$select public.undo_pt_session((select id from public.pt_sessions where pack_id = pg_temp.v('ten') and coach = 'Ko Zaw'))$$,
  'P0001', 'errors.ptUndoLate', 'only the latest session can be undone');
select results_eq($$select used from public.undo_pt_session((select id from public.pt_sessions where pack_id = pg_temp.v('ten') and coach = 'Ma Hnin'))$$,
  array[1], 'the latest is undone');
select results_eq($$select used from public.use_pt_session(pg_temp.v('one'))$$, array[1], 'the single session is used');
select throws_ok($$select public.use_pt_session(pg_temp.v('one'))$$, 'P0001', 'errors.ptUsedUp', 'a used-up pack takes no more');
reset role;
select results_eq($$select (data->>'coach') || ' ' || (data->>'left') from private.push_queue where kind = 'ptSession' order by created_at, id$$,
  array['Ko Zaw 9', 'Ma Hnin 8', 'Ma Hnin 0'], 'the member hears who trained them and how many are left');

-- ---------------------------------------------------------------- who sees and does what
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq($$select count(*)::int from public.pt_packs$$, array[2], 'members see their own packs');
select results_eq($$select count(*)::int from public.pt_sessions$$, array[2], 'and sessions');
select results_eq($$select count(*)::int from public.pt_packages$$, array[3], 'and the gym''s packs');
select throws_ok($$select public.use_pt_session(pg_temp.v('ten'))$$, 'P0001', 'errors.notAllowed', 'members cannot tick off sessions');
select throws_ok($$select public.sell_pt_pack('20000000-0000-4000-8000-000000000002', '70000000-0000-4000-8000-000000000001', 'cash')$$,
  'P0001', 'errors.notAllowed', 'or sell themselves a pack');
select throws_ok($$insert into public.pt_packs (gym_id, member_id, name, sessions, price)
  values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', 'Free', 100, 0)$$,
  '42501', null, 'or write packs directly');
reset role;
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq($$select count(*)::int from public.pt_packs where member_id = '20000000-0000-4000-8000-000000000002'$$, array[0],
  'other members see none of them');
reset role;
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok($$insert into public.pt_packages (name, sessions, price) values ('5 sessions', 5, 130000)$$, '42501', null,
  'the front desk does not set the gym''s packs');
select throws_ok($$select public.pt_report(current_date)$$, 'P0001', 'errors.notAllowed', 'or see the coach report');
reset role;

-- ---------------------------------------------------------------- the owner's report
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq($$select x->>'coach' || ': ' || (x->>'sessions') || ' sessions, ' || (x->>'members') || ' members, '
    || (x->>'packs') || ' packs, ' || (x->>'income')
  from jsonb_array_elements(public.pt_report(pg_temp.today())->'coaches') x$$,
  array['Ko Zaw: 1 sessions, 1 members, 1 packs, 250000', 'Ma Hnin: 1 sessions, 1 members, 1 packs, 25000',
        ': 0 sessions, 0 members, 1 packs, 30000'],
  'per coach: sessions, members trained, packs sold and income');
reset role;
-- The 10-session pack runs out of time.
update public.pt_packs set ends_on = pg_temp.today() - 1 where id = pg_temp.v('ten');
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok($$select public.use_pt_session(pg_temp.v('ten'))$$, 'P0001', 'errors.ptExpired', 'an expired pack takes no more');
reset role;

select * from finish();
rollback;
