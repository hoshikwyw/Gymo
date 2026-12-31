-- Stop QR sharing: the desk screen's changing code works for a minute; the owner can turn the printed
-- QR off. A check-in from a phone the account has not used in 30 days, while it used another, is
-- marked and the owner and desk are told; the desk can say the phones are fine.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- Ids from seed.sql: accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (checked in today), -03 Ko Htet,
-- -09 Ma Hnin (front desk). The gym's printed code is BAHAN234.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
-- The main branch's changing code, `back` 30 seconds ago.
create function pg_temp.live(back integer default 0) returns text language sql security definer as $$
  select private.live_code(s.secret, private.live_window() - back)
  from private.checkin_live_secrets s join public.gym_checkin_codes k on k.branch_id = s.branch_id
  where k.gym_id = '10000000-0000-4000-8000-000000000001'
  order by k.branch_id limit 1
$$;
create function pg_temp.told() returns text language sql security definer as $$
  select coalesce(string_agg(p.name || ':' || (n.data ->> 'name'), ', ' order by p.name), '') from public.notifications n
  join public.profiles p on p.id = n.profile_id where n.kind = 'sharedPhone'
$$;
grant execute on all functions in schema pg_temp to public;

select ok(pg_temp.live() ~ '^[A-HJ-NP-Z2-9]{8}$' and pg_temp.live() <> pg_temp.live(1), 'the changing code looks like a printed one and changes');

-- Ko Htet's earlier visits were from his own phone; Ma Thiri's from hers, but not today's.
update public.check_ins set device_id = 'phone-htet-1' where member_id = '20000000-0000-4000-8000-000000000003';
update public.check_ins set device_id = 'phone-thiri-1' where member_id = '20000000-0000-4000-8000-000000000002';

set local role authenticated;

select pg_temp.as_user('02');
select throws_ok('select * from public.live_checkin_code()', 'P0001', 'errors.notAllowed', 'a member cannot see the changing code');
select throws_ok('select * from public.shared_accounts()', 'P0001', 'errors.notAllowed', 'a member cannot see shared accounts');
select is_empty('select 1 from public.known_phones', 'a member cannot read known phones');

select pg_temp.as_user('09');
select results_eq('select code = pg_temp.live() and seconds_left between 1 and 30 and not live_only from public.live_checkin_code()',
  array[true], 'the desk gets the changing code and how long it lasts');
select throws_ok($$select public.set_checkin_live_only(null, true)$$, 'P0001', 'errors.notAllowed', 'the desk cannot turn the printed QR off');

-- Ma Thiri already came today: the code is checked before that.
select pg_temp.as_user('02');
select throws_ok($$select public.check_in(pg_temp.live(1))$$, 'P0001', 'errors.alreadyCheckedIn',
  'the code from the last 30 seconds still works');
select throws_ok($$select public.check_in(pg_temp.live(5))$$, 'P0001', 'errors.qrChanged', 'a photo of the changing QR stops working');
select throws_ok($$select public.check_in('BAHAN234')$$, 'P0001', 'errors.alreadyCheckedIn', 'the printed QR works while it is on');

select pg_temp.as_user('01');
select results_eq($$select public.set_checkin_live_only(null, true)$$, array[true], 'the owner turns the printed QR off');

select pg_temp.as_user('02');
select throws_ok($$select public.check_in('BAHAN234')$$, 'P0001', 'errors.qrChanged', 'then the printed QR is refused');
select throws_ok($$select public.check_in('WRONG234')$$, 'P0001', 'errors.wrongCheckInCode', 'a wrong code is still a wrong code');

select pg_temp.as_user('09');
select throws_ok($$select public.clock_in('BAHAN234')$$, 'P0001', 'errors.qrChanged', 'staff clock in with the changing QR too');

-- Ko Htet checks in from another phone.
select pg_temp.as_user('03');
select results_eq($$select new_phone and device_id = 'phone-friend' from public.check_in(pg_temp.live(), 'phone-friend')$$,
  array[true], 'a check-in from another phone is marked');
reset role;
select is(pg_temp.told(), 'Ko Zaw:Ko Htet, Ma Hnin:Ko Htet', 'the owner and the desk are told');
set local role authenticated;

select pg_temp.as_user('09');
select results_eq($$select phones from public.shared_accounts() where member_id = '20000000-0000-4000-8000-000000000003'$$,
  array[2], 'shared accounts lists him with 2 phones');
select results_eq($$select public.phones_are_fine('20000000-0000-4000-8000-000000000003')$$, array[2], 'the desk says both phones are fine');
select is_empty($$select 1 from public.shared_accounts() where member_id = '20000000-0000-4000-8000-000000000003'$$,
  'then he is off the list');

-- Ma Thiri comes back tomorrow (today's visit taken away here) from her own phone.
reset role;
delete from public.check_ins where member_id = '20000000-0000-4000-8000-000000000002' and at > now() - interval '1 hour';
set local role authenticated;
select pg_temp.as_user('02');
select results_eq($$select new_phone from public.check_in(pg_temp.live(), 'phone-thiri-1')$$, array[false], 'her own phone is not marked');

-- Changing the printed code changes the changing codes too.
reset role;
create temp table before as select pg_temp.live() as code;
set local role authenticated;
select pg_temp.as_user('01');
select lives_ok('select public.rotate_checkin_code()', 'the owner changes the printed code');
reset role;
select isnt(pg_temp.live(), (select code from before), 'a new printed code makes new changing codes');

select * from finish();
rollback;
