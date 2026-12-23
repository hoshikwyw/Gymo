-- Renewing in the app: the gym's wallet accounts, a member's renewal request (price, screenshot,
-- transaction number, one at a time), what members and the front desk see, confirming (membership
-- and payment, as at the counter), turning down and cancelling. Run with `npm run db:test`.
-- Everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri,
-- -03 Ko Htet, -04 Aung Paing (expired), -09 Ma Hnin (front desk); profiles 20000000-… alike.
create function pg_temp.proof(who text, n int) returns text language sql as $$
  select '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-0000000000' || who || '/payments/aaaaaaaa-aaaa-4aaa-8aaa-' || lpad(n::text, 12, '0') || '.jpg'
$$;
grant execute on all functions in schema pg_temp to public;
insert into storage.objects (bucket_id, name) values
  ('photos', pg_temp.proof('02', 1)), ('photos', pg_temp.proof('03', 2)), ('photos', pg_temp.proof('03', 3)),
  ('photos', pg_temp.proof('03', 4)), ('photos', pg_temp.proof('04', 5));
insert into public.push_devices (token, profile_id, platform, lang) values
  ('owner-phone-token-00000000000', '20000000-0000-4000-8000-000000000001', 'android', 'en'),
  ('hnin-phone-token-000000000000', '20000000-0000-4000-8000-000000000009', 'android', 'my'),
  ('thiri-phone-token-00000000000', '20000000-0000-4000-8000-000000000002', 'android', 'en'),
  ('htet-phone-token-000000000000', '20000000-0000-4000-8000-000000000003', 'android', 'en');
-- Start without wallet accounts (seed.sql adds some), so the owner adds them below.
delete from public.gym_pay_to;
create temporary table before as
  select membership_end, private.gym_price(gym_id, 1) as price from public.profiles where id = '20000000-0000-4000-8000-000000000002';
grant select on before to public;

-- ---------------------------------------------------------------- the gym's wallet accounts
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$insert into public.gym_pay_to (method, account_name, account_no) values ('kbzpay', 'Power House Gym', '09 123 456 789')$$,
  'the owner adds the gym''s KBZPay account');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok($$insert into public.gym_pay_to (method, account_name, account_no) values ('wavepay', 'Me', '09 450 888 999')$$,
  '42501', null, 'front-desk staff cannot add wallet accounts');
reset role;

-- ---------------------------------------------------------------- a member sends a renewal
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq($$select account_no from public.gym_pay_to$$, array['09 123 456 789'], 'members see where to pay');
select throws_ok($$select public.request_renewal(1, 'wavepay', pg_temp.proof('02', 1), '1234567890')$$, 'P0001', 'errors.invalidInput',
  'only to a wallet the gym has');
select throws_ok($$select public.request_renewal(2, 'kbzpay', pg_temp.proof('02', 1), '1234567890')$$, 'P0001', 'errors.invalidInput',
  'only for months the gym sells');
select throws_ok($$select public.request_renewal(1, 'kbzpay', pg_temp.proof('02', 9), '1234567890')$$, 'P0001', 'errors.proofRequired',
  'the screenshot must be uploaded');
select throws_ok($$select public.request_renewal(1, 'kbzpay', pg_temp.proof('03', 2), '1234567890')$$, 'P0001', 'errors.proofRequired',
  'and be the member''s own');
select throws_ok($$select public.request_renewal(1, 'kbzpay', pg_temp.proof('02', 1), ' - ')$$, 'P0001', 'errors.transactionNo',
  'the transaction number is needed');
select results_eq($$select status || ' ' || (amount = (select price from before))::text || ' ' || transaction_no
  from public.request_renewal(1, 'kbzpay', pg_temp.proof('02', 1), '၀၁၂၃ 4567-89')$$,
  array['pending true 0123456789'], 'the request waits, at the gym''s price, with a tidied number');
select throws_ok($$select public.request_renewal(1, 'kbzpay', pg_temp.proof('02', 1), '1111111111')$$, 'P0001', 'errors.renewalPending',
  'one request at a time');
select results_eq($$select count(*)::int from storage.objects where name = pg_temp.proof('02', 1)$$, array[1],
  'the member opens their own screenshot');
-- The delete rule lets uploaders delete only files that are not payment proof.
select results_eq($$select private.is_payment_proof(pg_temp.proof('02', 1))$$, array[true],
  'but cannot delete it: it is evidence');
reset role;
select results_eq($$select string_agg(p.name, ', ' order by p.name) from private.push_queue q join public.profiles p on p.id = q.profile_id
  where q.kind = 'renewalRequest'$$, array['Ko Zaw, Ma Hnin'], 'the owner and front desk get a push');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is_empty($$select 1 from public.renewal_requests$$, 'other members don''t see it');
select results_eq($$select count(*)::int from storage.objects where name = pg_temp.proof('02', 1)$$, array[0],
  'nor its screenshot');
select throws_ok($$select public.request_renewal(1, 'kbzpay', pg_temp.proof('03', 2), '0123456789')$$, 'P0001', 'errors.transactionUsed',
  'a transaction number already sent is refused');
select throws_ok($$select public.approve_renewal((select id from public.renewal_requests limit 1))$$, 'P0001', 'errors.notAllowed',
  'members cannot confirm');
reset role;

-- ---------------------------------------------------------------- the front desk confirms
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select results_eq($$select count(*)::int from public.renewal_requests where status = 'pending'$$, array[1],
  'the front desk sees the waiting request');
select lives_ok($$select public.approve_renewal((select id from public.renewal_requests where status = 'pending'))$$,
  'the front desk confirms it');
select throws_ok($$select public.approve_renewal((select id from public.renewal_requests where status = 'approved'))$$,
  'P0001', 'errors.renewalDecided', 'a request is confirmed once');
reset role;
select results_eq($$select (p.membership_end = greatest(b.membership_end, now()) + interval '1 month')::text
  from public.profiles p, before b where p.id = '20000000-0000-4000-8000-000000000002'$$, array['true'],
  'the membership runs one month longer');
select results_eq($$select x.amount = r.amount and x.proof_path = r.proof_path and x.transaction_no = r.transaction_no and x.branch_id is not null
  from public.renewal_requests r join public.payments x on x.id = r.payment_id where r.status = 'approved'$$, array[true],
  'the payment is recorded with its screenshot, number and branch');
select results_eq($$select count(*)::int from private.push_queue where kind = 'renewed' and profile_id = '20000000-0000-4000-8000-000000000002'$$,
  array[1], 'the member gets the "renewed" push');

-- ---------------------------------------------------------------- turning down and cancelling
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select lives_ok($$select public.request_renewal(1, 'kbzpay', pg_temp.proof('03', 2), '5555555555')$$, 'another member sends one');
reset role;
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok($$select public.reject_renewal((select id from public.renewal_requests where status = 'pending'), ' ')$$,
  'P0001', 'errors.required', 'turning one down needs a reason');
select lives_ok($$select public.reject_renewal((select id from public.renewal_requests where status = 'pending'), 'No such payment in KBZPay')$$,
  'the front desk turns it down');
reset role;
select results_eq($$select data->>'reason' from private.push_queue where kind = 'renewalRejected' and profile_id = '20000000-0000-4000-8000-000000000003'$$,
  array['No such payment in KBZPay'], 'the member gets the reason as a push');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq($$select note from public.renewal_requests where status = 'rejected'$$, array['No such payment in KBZPay'],
  'and sees it in the app');
select throws_ok($$select public.cancel_renewal((select id from public.renewal_requests where status = 'rejected'))$$, 'P0001', 'errors.notAllowed',
  'a decided request cannot be cancelled');
select lives_ok($$select public.cancel_renewal((select id from public.request_renewal(1, 'kbzpay', pg_temp.proof('03', 3), '6666666666')))$$,
  'a member takes back a waiting request');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select lives_ok($$select public.request_renewal(1, 'kbzpay', pg_temp.proof('04', 5), '7777777777')$$,
  'a member whose membership ended can renew in the app');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$delete from public.gym_pay_to where method = 'kbzpay'$$, 'the owner removes the account');
reset role;

select * from finish();
rollback;
