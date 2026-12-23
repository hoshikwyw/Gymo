-- Class booking tests: spots, the waiting list, who may book and when, what members and the front
-- desk can see, cancelling (the first person waiting moves in and gets a push) and the owner changing
-- a class. Run with `npm run db:test`. Everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri,
-- -03 Ko Htet (3 days left), -04 Aung Paing (expired), -09 Ma Hnin (front desk); profiles
-- 20000000-… with the same endings, plus -05 Su Myat, -06 Nay Lin and -07 Thura (no app).
create temporary table ids (k text primary key, v uuid, d date);
grant all on ids to public;
-- Tomorrow evening, with 2 spots; a class in 5 days (after Ko Htet's membership ends); a walk-in
-- class; and one that started at midnight today.
do $$
declare
  today date := private.gym_today('10000000-0000-4000-8000-000000000001');
  r record;
  cid uuid;
begin
  for r in select * from (values ('evening', 1, 2), ('later', 5, 5), ('walkin', 1, null), ('started', 0, 5)) v(k, n, spots) loop
    insert into public.gym_classes (gym_id, weekday, starts_at, minutes, name, coach, spots)
    values ('10000000-0000-4000-8000-000000000001', extract(isodow from today + r.n),
            case when r.n = 0 then '00:00'::time else '18:00'::time end, 60, 'Test ' || r.k, '', r.spots)
    returning id into cid;
    insert into ids values (r.k, cid, today + r.n);
  end loop;
end $$;
insert into public.push_devices (token, profile_id, platform, lang)
values ('htet-phone-token-000000000000', '20000000-0000-4000-8000-000000000003', 'android', 'en');

create function pg_temp.c(k text) returns uuid language sql as $$ select v from ids where ids.k = c.k $$;
create function pg_temp.d(k text) returns date language sql as $$ select d from ids where ids.k = d.k $$;
grant execute on all functions in schema pg_temp to public;

-- ---------------------------------------------------------------- booking
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq($$select waiting from public.book_class(pg_temp.c('evening'), pg_temp.d('evening'))$$, array[false],
  'a member books a spot');
select lives_ok($$select public.book_class(pg_temp.c('evening'), pg_temp.d('evening'))$$, 'booking twice is harmless');
select results_eq($$select count(*)::int from public.class_bookings$$, array[1], 'and makes one booking');
select throws_ok($$select public.book_class(pg_temp.c('walkin'), pg_temp.d('walkin'))$$, 'P0001', 'errors.noBooking',
  'a walk-in class is not booked');
select throws_ok($$select public.book_class(pg_temp.c('started'), pg_temp.d('started'))$$, 'P0001', 'errors.classStarted',
  'a class that started cannot be booked');
select throws_ok($$select public.book_class(pg_temp.c('evening'), pg_temp.d('evening') + 1)$$, 'P0001', 'errors.invalidInput',
  'only on the class''s weekday');
select throws_ok($$select public.book_class(pg_temp.c('evening'), pg_temp.d('evening') + 7)$$, 'P0001', 'errors.invalidInput',
  'at most 7 days ahead');
select throws_ok($$select public.book_class(pg_temp.c('evening'), pg_temp.d('evening'), '20000000-0000-4000-8000-000000000005')$$,
  'P0001', 'errors.notAllowed', 'a member cannot book for someone else');
select throws_ok($$insert into public.class_bookings (gym_id, class_id, class_date, member_id) values
  ('10000000-0000-4000-8000-000000000001', pg_temp.c('later'), pg_temp.d('later'), '20000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'nobody books by writing to the table');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select throws_ok($$select public.book_class(pg_temp.c('evening'), pg_temp.d('evening'))$$, 'P0001', 'errors.expired',
  'an expired member cannot book');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select results_eq($$select waiting::text || ' ' || (booked_by = '20000000-0000-4000-8000-000000000009')::text
  from public.book_class(pg_temp.c('evening'), pg_temp.d('evening'), '20000000-0000-4000-8000-000000000005')$$,
  array['false true'], 'the front desk books a member who has no app: the class is now full');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq($$select waiting from public.book_class(pg_temp.c('evening'), pg_temp.d('evening'))$$, array[true],
  'when it is full, the next member goes on the waiting list');
select results_eq($$select booked || '/' || waiting || ' ' || mine || ' #' || place from public.class_spots() where class_id = pg_temp.c('evening')$$,
  array['2/1 waiting #1'], 'they see how full it is and their place in the waiting list');
select throws_ok($$select public.book_class(pg_temp.c('later'), pg_temp.d('later'))$$, 'P0001', 'errors.endsBeforeClass',
  'a member cannot book a class after their membership ends');
select results_eq($$select count(*)::int from public.class_bookings$$, array[1], 'members only see their own bookings');
select is_empty($$select 1 from public.class_spots() where class_id in (pg_temp.c('walkin'))$$, 'walk-in classes have no spots');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq($$select mine || ' ' || coalesce(place::text, '-') from public.class_spots() where class_id = pg_temp.c('evening')$$,
  array['booked -'], 'a booked member sees their spot');
reset role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select results_eq($$select count(*)::int from public.class_bookings$$, array[3], 'the front desk sees everyone''s bookings');
reset role;

-- ---------------------------------------------------------------- cancelling
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok($$select public.cancel_booking(pg_temp.c('evening'), pg_temp.d('evening'), '20000000-0000-4000-8000-000000000003')$$,
  'P0001', 'errors.notAllowed', 'a member cannot cancel someone else''s booking');
select lives_ok($$select public.cancel_booking(pg_temp.c('evening'), pg_temp.d('evening'))$$, 'a member cancels their booking');
select throws_ok($$select public.cancel_booking(pg_temp.c('evening'), pg_temp.d('evening'))$$, 'P0001', 'errors.notFound',
  'there is nothing left to cancel');
reset role;

select results_eq($$select waiting from public.class_bookings where member_id = '20000000-0000-4000-8000-000000000003'$$,
  array[false], 'the first person waiting gets the free spot');
select results_eq($$select (data->>'name') || ' ' || (data->>'time') || ' ' || (data->>'path') from private.push_queue
  where kind = 'classSpot' and profile_id = '20000000-0000-4000-8000-000000000003'$$,
  array['Test evening 18:00 /member/today'], 'and a push tells them');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select lives_ok($$select public.cancel_booking(pg_temp.c('evening'), pg_temp.d('evening'), '20000000-0000-4000-8000-000000000005')$$,
  'the front desk cancels for a member');
-- Full again with Ko Htet and Ma Thiri, then two people wait.
do $$ begin
  perform public.book_class(pg_temp.c('evening'), pg_temp.d('evening'), '20000000-0000-4000-8000-000000000002');
  perform public.book_class(pg_temp.c('evening'), pg_temp.d('evening'), '20000000-0000-4000-8000-000000000006');
  perform public.book_class(pg_temp.c('evening'), pg_temp.d('evening'), '20000000-0000-4000-8000-000000000007');
end $$;
select results_eq($$select count(*)::int from public.class_bookings where waiting$$, array[2], 'two people wait');
update public.gym_classes set spots = 3 where id = pg_temp.c('evening');
reset role;
select results_eq($$select spots::int from public.gym_classes where id = pg_temp.c('evening')$$, array[2],
  'front-desk staff cannot change a class');

-- ---------------------------------------------------------------- the owner changes the class
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}';
update public.gym_classes set spots = 3 where id = pg_temp.c('evening');
select results_eq($$select p.name from public.class_bookings b join public.profiles p on p.id = b.member_id where b.waiting$$,
  array['Thura'], 'one more spot: the first person waiting moves in, the next keeps waiting');
update public.gym_classes set spots = 1 where id = pg_temp.c('evening');
select results_eq($$select count(*)::int from public.class_bookings where not waiting$$, array[3],
  'fewer spots: everyone booked keeps their spot');
update public.gym_classes set spots = null where id = pg_temp.c('evening');
select is_empty($$select 1 from public.class_bookings$$, 'booking turned off: upcoming bookings are dropped');
reset role;

select * from finish();
rollback;
