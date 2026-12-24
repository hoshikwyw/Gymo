-- Gym shop tests: the owner lists products; the front desk sells, the stock goes down and running out
-- is refused; a sale sent twice is recorded once; the owner hears when stock runs low; a sale can be
-- taken back until a cash close counts it; restocking can add an expense; cash sales go into the cash
-- drawer, and sales into profit and the shop report. Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member),
-- -09 Ma Hnin (front desk); profiles 20000000-… alike.
create temporary table ids (k text primary key, v uuid);
grant all on ids to public;
insert into ids values ('water', gen_random_uuid()), ('towel', gen_random_uuid()), ('r1', gen_random_uuid()), ('sale', null);
create function pg_temp.v(k text) returns uuid language sql as $$ select v from ids where ids.k = v.k $$;
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
grant execute on all functions in schema pg_temp to public;
insert into public.push_devices (token, profile_id, platform) values (repeat('d', 40), '20000000-0000-4000-8000-000000000001', 'android');

set local role authenticated;

-- ---------------------------------------------------------------- products
select pg_temp.as_user('01');
select lives_ok($$insert into public.products (gym_id, name, price, stock, low_at)
  values ('10000000-0000-4000-8000-000000000001', 'Water', 500, 12, 10),
         ('10000000-0000-4000-8000-000000000001', 'Towel hire', 1000, null, 5)$$, 'the owner lists water (12 in stock) and towel hire');
update ids set v = (select id from public.products where name = 'Water') where k = 'water';
update ids set v = (select id from public.products where name = 'Towel hire') where k = 'towel';
select throws_ok($$update public.products set stock = 99 where id = pg_temp.v('water')$$, '42501', null, 'nobody sets the stock by hand');

select pg_temp.as_user('09');
select results_eq($$select count(*)::int from public.products$$, array[2], 'the front desk sees the products');
select throws_ok($$insert into public.products (gym_id, name, price) values ('10000000-0000-4000-8000-000000000001', 'Snack', 800)$$,
  '42501', null, 'but does not add them');

-- ---------------------------------------------------------------- selling
select results_eq(format($$select total, method::text from public.sell('[{"product": "%s", "qty": 2}, {"product": "%s", "qty": 1}, {"product": "%s", "qty": 1}]', 'cash', request_id => pg_temp.v('r1'))$$,
  pg_temp.v('water'), pg_temp.v('towel'), pg_temp.v('water')),
  $$values (2500, 'cash')$$, 'the desk sells 3 water and a towel for 2,500 Ks cash');
select results_eq($$select stock from public.products where id = pg_temp.v('water')$$, array[9], 'the water stock goes down to 9');
select lives_ok(format($$select public.sell('[{"product": "%s", "qty": 3}]', 'cash', request_id => pg_temp.v('r1'))$$, pg_temp.v('water')),
  'the same sale sent again');
select results_eq($$select count(*)::int, sum(total)::int from public.sales$$, $$values (1, 2500)$$, 'is recorded once');
select results_eq($$select count(*)::int from public.sale_items i join public.sales s on s.id = i.sale_id where s.request_id = pg_temp.v('r1')$$,
  array[2], 'with one line per product');
select throws_ok(format($$select public.sell('[{"product": "%s", "qty": 10}]', 'kbzpay')$$, pg_temp.v('water')),
  'P0001', 'errors.outOfStock', 'selling more than is left is refused');
select lives_ok(format($$select public.sell('[{"product": "%s", "qty": 9}]', 'kbzpay')$$, pg_temp.v('water')), 'the rest is sold by KBZPay');
select throws_ok($$select public.sell('[]', 'cash')$$, 'P0001', 'errors.invalidInput', 'an empty sale is refused');

-- ---------------------------------------------------------------- taking a sale back, restocking
update ids set v = (select id from public.sales where method = 'kbzpay') where k = 'sale';
select lives_ok($$select public.undo_sale(pg_temp.v('sale'))$$, 'the desk takes the KBZPay sale back');
select results_eq($$select stock from public.products where id = pg_temp.v('water')$$, array[9], 'and the water comes back');

select pg_temp.as_user('01');
select results_eq($$select stock from public.restock_product(pg_temp.v('water'), 24, 9000)$$, array[33], 'the owner adds 24 bottles');
select results_eq($$select category, amount from public.expenses where note = 'Water × 24'$$, $$values ('stock'::text, 9000)$$, 'their cost is a stock expense');
select throws_ok($$select public.restock_product(pg_temp.v('towel'), 5)$$, 'P0001', 'errors.invalidInput', 'something without stock is not restocked');

-- ---------------------------------------------------------------- the drawer, profit and the report
select is((public.cash_drawer()->>'shop_in')::int, 2500, 'the cash sale is in the drawer');
select results_eq($$select (r->>'total')::int, (r->>'sales')::int, r->'products'->0->>'name' from public.shop_report(current_date) r$$,
  $$values (2500, 1, 'Water')$$, 'the shop report: 2,500 Ks from 1 sale, water first');
select ok((select (m->>'income')::int from jsonb_array_elements(public.profit_report(current_date)->'months') m order by m->>'month' desc limit 1) >= 2500,
  'sales count as income in profit');

select pg_temp.as_user('09');
select lives_ok($$select public.close_cash(null, (select coalesce(sum(amount), 0)::int from public.payments where method = 'cash' and paid_at >= current_date) + 2500)$$,
  'the desk closes the drawer');
select results_eq($$select shop_in, sales from public.cash_closes$$, $$values (2500, 1)$$, 'the close counted the cash sale');
select throws_ok($$select public.undo_sale(id) from public.sales where request_id = pg_temp.v('r1')$$, 'P0001', 'errors.saleClosed',
  'a counted sale cannot be taken back');

select pg_temp.as_user('02');
select throws_ok(format($$select public.sell('[{"product": "%s", "qty": 1}]', 'cash')$$, pg_temp.v('water')), 'P0001', 'errors.notAllowed',
  'a member cannot sell');

reset role;
select results_eq($$select count(*)::int from private.push_queue where kind = 'lowStock' and data->>'name' = 'Water'$$, array[1],
  'the owner heard once that water was running low');
select * from finish();
rollback;
