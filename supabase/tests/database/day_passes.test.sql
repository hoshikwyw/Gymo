-- Day passes: the owner sets the passes the desk sells; the desk sells one to a visitor (the first visit),
-- ticks off later visits once a day until it is used up or ends, offline sends are recorded once, the sale
-- is in the cash drawer and taking it back takes the pass back; the owner sees who later became a member.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member),
-- -09 Ma Hnin (front desk).
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

-- ---------------------------------------------------------------- the passes
select pg_temp.as_user('09');
select throws_ok($$select public.set_day_pass_options('[{"name": "Day pass", "visits": 1, "days": 1, "price": 5000}]')$$,
  'P0001', 'errors.notAllowed', 'the front desk cannot set the passes');
select pg_temp.as_user('01');
select throws_ok($$select public.set_day_pass_options('[{"name": "10 visits", "visits": 10, "days": 5, "price": 40000}]')$$,
  'P0001', 'errors.invalidInput', 'one visit a day: 10 visits need at least 10 days');
select throws_ok($$select public.set_day_pass_options('[{"name": "Day", "visits": 1, "days": 1, "price": 5000}, {"name": " day ", "visits": 1, "days": 2, "price": 6000}]')$$,
  'P0001', 'errors.invalidInput', 'two passes cannot have the same name');
select results_eq($$select jsonb_array_length(day_pass_options) from public.set_day_pass_options(
  '[{"name": " Day pass ", "visits": 1, "days": 1, "price": 5000}, {"name": "10 visits", "visits": 10, "days": 60, "price": 40000}]')$$,
  array[2], 'the owner sells a day pass and a 10-visit pass');
select results_eq($$select day_pass_options->0->>'name' from public.gyms$$, array['Day pass'], 'names are kept trimmed');

-- ---------------------------------------------------------------- selling
select pg_temp.as_user('09');
select results_eq($$select used || '/' || visits || ' ' || (last_day = (now() at time zone 'Asia/Yangon')::date)
  from public.sell_day_pass('Day pass', 'Ko Aung', '', 'cash')$$, array['1/1 true'], 'the desk sells a day pass: one visit, used today');
select throws_ok($$select public.sell_day_pass('Month pass', 'Ko Aung', '', 'cash')$$, 'P0001', 'errors.passNotSold', 'only the passes the owner set');
select throws_ok($$select public.sell_day_pass('Day pass', 'Ko Aung', '12345', 'cash')$$, 'P0001', 'errors.invalidPhone', 'a phone must look like one');
select throws_ok($$select public.sell_day_pass('Day pass', '  ', '', 'cash')$$, 'P0001', 'errors.invalidInput', 'a visitor needs a name');
select lives_ok($$select public.sell_day_pass('10 visits', 'Ma Su', '09 777 111 222', 'kbzpay', null, null, now() - interval '2 days')$$,
  'a 10-visit pass sold two days ago (offline)');
select results_eq($$select used || ' ' || (last_day - (now() at time zone 'Asia/Yangon')::date) from public.day_passes where name = 'Ma Su'$$,
  array['1 57'], 'it lasts 60 days from the day it was sold');
select results_eq($$select string_agg(i.name || ' ' || s.method || ' ' || s.total, ', ' order by s.total)
  from public.day_passes d join public.sales s on s.id = d.sale_id join public.sale_items i on i.sale_id = s.id$$,
  array['Day pass cash 5000, 10 visits kbzpay 40000'], 'each pass is a shop sale with one line');
select pg_temp.as_user('02');
select throws_ok($$select public.sell_day_pass('Day pass', 'Ko Aung', '', 'cash')$$, 'P0001', 'errors.notAllowed', 'members cannot sell passes');
select results_eq($$select count(*)::int from public.day_passes$$, array[0], 'members cannot see passes');

-- ---------------------------------------------------------------- visits
select pg_temp.as_user('09');
select lives_ok($$select public.use_day_pass((select id from public.day_passes where name = 'Ma Su'))$$, 'Ma Su comes back today');
select results_eq($$select used from public.day_passes where name = 'Ma Su'$$, array[2], 'two of ten visits used');
select throws_ok($$select public.use_day_pass((select id from public.day_passes where name = 'Ma Su'))$$, 'P0001', 'errors.alreadyCheckedIn',
  'one visit a day');
select throws_ok($$select public.use_day_pass((select id from public.day_passes where name = 'Ko Aung'))$$, 'P0001', 'errors.passUsedUp',
  'a day pass is used up by its sale');
select lives_ok($$select public.sell_day_pass('Day pass', 'Ko Old', '', 'cash', null, null, now() - interval '2 days')$$, 'a day pass from two days ago');
select throws_ok($$select public.use_day_pass((select id from public.day_passes where name = 'Ko Old'))$$, 'P0001', 'errors.passEnded',
  'a pass cannot be used after its last day');

-- ---------------------------------------------------------------- sent twice, taken back
select lives_ok($$select public.sell_day_pass('Day pass', 'Ko Twice', '', 'cash', null, 'aaaaaaaa-0000-4000-8000-000000000001');
  select public.sell_day_pass('Day pass', 'Ko Twice', '', 'cash', null, 'aaaaaaaa-0000-4000-8000-000000000001')$$, 'a pass sent twice');
select results_eq($$select count(*)::int from public.day_passes where name = 'Ko Twice'$$, array[1], 'is sold once');
select lives_ok($$select public.undo_sale((select sale_id from public.day_passes where name = 'Ko Twice'))$$, 'the desk takes the sale back');
select results_eq($$select count(*)::int from public.day_passes where name = 'Ko Twice'$$, array[0], 'and the pass is gone');

-- ---------------------------------------------------------------- the owner's numbers
select pg_temp.as_user('01');
insert into public.profiles (gym_id, role, name, phone) values ('10000000-0000-4000-8000-000000000001', 'member', 'Ma Su', '09777111222');
select results_eq($$select (r->>'sold') || ' ' || (r->>'income') || ' ' || (r->>'joined') from public.day_pass_report(current_date) r$$,
  array['3 50000 1'], 'the owner sees 3 passes sold for 50,000 Ks, and Ma Su became a member');

select * from finish();
rollback;
