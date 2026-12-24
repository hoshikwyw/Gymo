-- Offline front desk tests: actions saved on the phone come in later with their own id and the time
-- they happened. Sending one twice records it once; saved times older than 3 days or in the future are
-- refused; the usual rules still apply on the day it happened. Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-02 Ma Thiri (member), -09 Ma Hnin (front
-- desk); profiles 20000000-… alike, plus -05 Su Myat and -06 Nay Lin.
create temporary table ids (k text primary key, v uuid, t timestamptz);
grant all on ids to public;
insert into ids values
  ('ci', gen_random_uuid(), now() - interval '2 hours'),
  ('renew', gen_random_uuid(), now() - interval '1 day'),
  ('pt', gen_random_uuid(), now() - interval '3 hours'),
  -- Yesterday noon in the gym's calendar: Ma Thiri came yesterday (seed.sql).
  ('yesterday', gen_random_uuid(), ((now() at time zone 'Asia/Yangon')::date - 1 + time '12:00') at time zone 'Asia/Yangon');
create function pg_temp.v(k text) returns uuid language sql as $$ select v from ids where ids.k = v.k $$;
create function pg_temp.t(k text) returns timestamptz language sql as $$ select t from ids where ids.k = t.k $$;
grant execute on all functions in schema pg_temp to public;
insert into public.pt_packs (id, gym_id, member_id, name, coach, sessions, price)
  values ('71000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', '10 sessions', 'Ko Zaw', 10, 250000);

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';

-- ---------------------------------------------------------------- check-ins
select results_eq($$select at from public.owner_check_in('20000000-0000-4000-8000-000000000005', null, pg_temp.v('ci'), pg_temp.t('ci'))$$,
  $$select pg_temp.t('ci')$$, 'a saved check-in keeps the time it happened');
select lives_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000005', null, pg_temp.v('ci'), pg_temp.t('ci'))$$,
  'sending it again is fine');
select results_eq($$select count(*)::int from public.check_ins where member_id = '20000000-0000-4000-8000-000000000005' and at >= now() - interval '1 day'$$,
  array[1], 'and checks in once');
select throws_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000003', null, gen_random_uuid(), now() - interval '4 days')$$,
  'P0001', 'errors.offlineTooOld', 'saved more than 3 days ago: refused');
select throws_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000003', null, gen_random_uuid(), now() + interval '1 hour')$$,
  'P0001', 'errors.invalidInput', 'a time in the future: refused');
select throws_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000002', null, pg_temp.v('yesterday'), pg_temp.t('yesterday'))$$,
  'P0001', 'errors.alreadyCheckedIn', 'once a day still counts, on the day it happened');
select lives_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000003')$$, 'without an id or time it works as before');

-- ---------------------------------------------------------------- renewals
create temporary table before_end as select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000006';
grant select on before_end to public;
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000006', 1, 50000, 'cash',
  request_id => pg_temp.v('renew'), happened_at => pg_temp.t('renew'))$$, 'a saved renewal goes through');
create temporary table after_end as select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000006';
grant select on after_end to public;
select lives_ok($$select public.renew_membership('20000000-0000-4000-8000-000000000006', 1, 50000, 'cash',
  request_id => pg_temp.v('renew'), happened_at => pg_temp.t('renew'))$$, 'sent again');
select results_eq($$select count(*)::int, min(paid_at) from public.payments where request_id = pg_temp.v('renew')$$,
  $$select 1, pg_temp.t('renew')$$, 'one payment, dated when it was paid');
select results_eq($$select membership_end from public.profiles where id = '20000000-0000-4000-8000-000000000006'$$,
  $$select membership_end from after_end$$, 'and the membership is extended once');
select ok((select membership_end from after_end) > (select membership_end from before_end), 'by the month paid for');

-- ---------------------------------------------------------------- training sessions
select results_eq($$select used from public.use_pt_session('71000000-0000-4000-8000-000000000001', null, pg_temp.v('pt'), pg_temp.t('pt'))$$,
  array[1], 'a saved training session is ticked off');
select results_eq($$select used from public.use_pt_session('71000000-0000-4000-8000-000000000001', null, pg_temp.v('pt'), pg_temp.t('pt'))$$,
  array[1], 'once, however often it is sent');
select results_eq($$select at from public.pt_sessions where request_id = pg_temp.v('pt')$$, $$select pg_temp.t('pt')$$,
  'at the time it happened');
reset role;

-- ---------------------------------------------------------------- nobody else can replay an id
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok($$select public.owner_check_in('20000000-0000-4000-8000-000000000005', null, pg_temp.v('ci'))$$,
  'P0001', 'errors.notAllowed', 'a member cannot use the front desk''s ids');
reset role;

select * from finish();
rollback;
