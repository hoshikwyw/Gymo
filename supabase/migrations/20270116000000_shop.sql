-- The gym shop. The owner lists what the front desk sells (water, drinks, supplements, towels), with a
-- price and, for things that run out, the stock and when to warn. The front desk taps items into a sale
-- and takes cash or a wallet payment; a sale made offline is sent later like other desk actions. Cash
-- sales go into the cash drawer count, sales count as income in profit, and restocking can add its cost
-- as a "stock" expense. The owner gets a push when something runs low.
--
-- Stock is kept for the whole gym, not per branch.

-- ---------------------------------------------------------------- a new expense category
alter table public.expenses drop constraint expenses_category_check;
alter table public.expenses add constraint expenses_category_check
  check (category in ('rent', 'salary', 'coach', 'electricity', 'fuel', 'water', 'equipment', 'repairs', 'marketing', 'stock', 'other'));
alter table public.recurring_expenses drop constraint recurring_expenses_category_check;
alter table public.recurring_expenses add constraint recurring_expenses_category_check
  check (category in ('rent', 'salary', 'coach', 'electricity', 'fuel', 'water', 'equipment', 'repairs', 'marketing', 'stock', 'other'));

-- ---------------------------------------------------------------- products
create table public.products (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  name text not null check (length(trim(name)) between 1 and 60),
  price integer not null check (price between 1 and 100000000),
  -- Null: not counted (a service, or something that never runs out).
  stock integer check (stock between 0 and 1000000),
  -- Warn the owner when the stock comes down to this.
  low_at integer not null default 5 check (low_at between 0 and 10000),
  -- Taken off the shop; old sales keep their name.
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp()
);
create index products_gym on public.products (gym_id);

alter table public.products enable row level security;
create policy "product: the desk reads" on public.products for select to authenticated using ((select private.is_gym_staff(gym_id)));
create policy "product: owner adds" on public.products for insert to authenticated with check ((select private.is_gym_owner(gym_id)));
create policy "product: owner edits" on public.products for update to authenticated
  using ((select private.is_gym_owner(gym_id))) with check ((select private.is_gym_owner(gym_id)));
revoke all on public.products from anon, authenticated;
grant select on public.products to authenticated;
-- The stock changes only by selling and restocking, after it is first set.
grant insert (gym_id, name, price, stock, low_at) on public.products to authenticated;
grant update (name, price, low_at, active) on public.products to authenticated;
create trigger products_locked before insert or update or delete on public.products
  for each row execute function private.block_locked_gym('gym_id');

-- ---------------------------------------------------------------- sales
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  branch_id uuid references public.branches on delete set null,
  sold_by uuid references public.profiles on delete set null,
  method public.payment_method not null,
  total integer not null check (total >= 0),
  sold_at timestamptz not null default now(),
  request_id uuid unique,
  cash_close_id uuid references public.cash_closes on delete set null
);
create index sales_gym on public.sales (gym_id, sold_at desc);
create index sales_open_cash on public.sales (branch_id, sold_at) where method = 'cash' and cash_close_id is null;
create trigger sales_branch before insert or update of branch_id on public.sales
  for each row execute function private.fill_branch();

create table public.sale_items (
  id bigint generated always as identity primary key,
  sale_id uuid not null references public.sales on delete cascade,
  product_id uuid references public.products on delete set null,
  -- As it was when sold.
  name text not null,
  price integer not null,
  qty integer not null check (qty between 1 and 100)
);
create index sale_items_sale on public.sale_items (sale_id);
create index sale_items_product on public.sale_items (product_id);

alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
create policy "sale: the desk reads" on public.sales for select to authenticated using ((select private.is_gym_staff(gym_id)));
create policy "sale item: the desk reads" on public.sale_items for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id and (select private.is_gym_staff(s.gym_id))));
revoke all on public.sales from anon, authenticated;
revoke all on public.sale_items from anon, authenticated;
grant select on public.sales, public.sale_items to authenticated;
create trigger sales_locked before insert or update or delete on public.sales
  for each row execute function private.block_locked_gym('gym_id');

-- ---------------------------------------------------------------- selling
/**
 * The front desk sells: items [{product, qty}] paid by `method`. Refused when something has run out.
 * Like other desk actions it takes a request id and the time it happened, for sales made offline.
 */
create function public.sell(
  items jsonb, method public.payment_method, at_branch uuid default null, request_id uuid default null, happened_at timestamptz default null
)
returns public.sales
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  me uuid := private.my_profile_id();
  s public.sales;
  line record;
  pr public.products;
  t timestamptz;
  sum_total integer := 0;
begin
  if g is null or not private.is_gym_staff(g) then raise exception 'errors.notAllowed'; end if;
  if sell.request_id is not null then
    select * into s from public.sales x where x.request_id = sell.request_id and x.gym_id = g;
    if found then return s; end if;
  end if;
  if jsonb_typeof(sell.items) <> 'array' or jsonb_array_length(sell.items) not between 1 and 20 then raise exception 'errors.invalidInput'; end if;
  if exists (select 1 from jsonb_array_elements(sell.items) e
             where jsonb_typeof(e->'qty') <> 'number' or (e->>'qty')::numeric <> floor((e->>'qty')::numeric)
                or (e->>'qty')::numeric not between 1 and 100 or coalesce(e->>'product', '') !~ '^[0-9a-f-]{36}$') then
    raise exception 'errors.invalidInput';
  end if;
  t := private.desk_time(sell.happened_at);
  insert into public.sales (gym_id, branch_id, sold_by, method, total, sold_at, request_id)
    values (g, sell.at_branch, me, sell.method, 0, t, sell.request_id)
    returning * into s;
  for line in
    select (e->>'product')::uuid as product, sum((e->>'qty')::integer)::integer as qty
    from jsonb_array_elements(sell.items) e group by 1 order by 1
  loop
    select * into pr from public.products where id = line.product and gym_id = g and active for update;
    if not found then raise exception 'errors.notFound'; end if;
    if line.qty > 100 then raise exception 'errors.invalidInput'; end if;
    if pr.stock is not null and pr.stock < line.qty then raise exception 'errors.outOfStock'; end if;
    insert into public.sale_items (sale_id, product_id, name, price, qty) values (s.id, pr.id, pr.name, pr.price, line.qty);
    sum_total := sum_total + pr.price * line.qty;
    if pr.stock is not null then
      update public.products set stock = stock - line.qty where id = pr.id;
      -- The owner hears once, when the stock comes down to the warning level.
      if pr.stock > pr.low_at and pr.stock - line.qty <= pr.low_at then
        perform private.queue_push(
          array(select id from public.profiles where gym_id = g and role = 'owner'),
          'lowStock', jsonb_build_object('name', pr.name, 'left', pr.stock - line.qty, 'path', '/owner/dashboard/shop'));
      end if;
    end if;
  end loop;
  update public.sales set total = sum_total where id = s.id returning * into s;
  return s;
end $$;

/**
 * Takes a sale back (a mistake): the stock comes back. The front desk can do it on the day of the sale,
 * the owner any time; never once a cash close counted it.
 */
create function public.undo_sale(sale_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.sales;
begin
  select * into s from public.sales where id = undo_sale.sale_id for update;
  if not found or not private.is_gym_staff(s.gym_id) then raise exception 'errors.notFound'; end if;
  if s.cash_close_id is not null then raise exception 'errors.saleClosed'; end if;
  if not private.is_gym_owner(s.gym_id)
     and (s.sold_at at time zone (select timezone from public.gyms where id = s.gym_id))::date <> private.gym_today(s.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  update public.products p set stock = p.stock + i.qty
  from public.sale_items i where i.sale_id = s.id and p.id = i.product_id and p.stock is not null;
  delete from public.sales where id = s.id;
  return s.id;
end $$;

/** The owner adds stock; with a cost, it is also added as a "stock" expense. */
create function public.restock_product(product uuid, qty integer, cost integer default null)
returns public.products
language plpgsql security definer set search_path = '' as $$
declare
  pr public.products;
begin
  select * into pr from public.products where id = restock_product.product for update;
  if not found or not private.is_gym_owner(pr.gym_id) then raise exception 'errors.notFound'; end if;
  if pr.stock is null or restock_product.qty is null or restock_product.qty not between 1 and 10000
     or pr.stock + restock_product.qty > 1000000 or (restock_product.cost is not null and restock_product.cost not between 1 and 1000000000) then
    raise exception 'errors.invalidInput';
  end if;
  update public.products set stock = stock + restock_product.qty where id = pr.id returning * into pr;
  if restock_product.cost is not null then
    insert into public.expenses (gym_id, branch_id, category, amount, spent_on, note)
      values (pr.gym_id, null, 'stock', restock_product.cost, private.gym_today(pr.gym_id), left(pr.name || ' × ' || restock_product.qty, 200));
  end if;
  return pr;
end $$;

/** The month's shop sales: the total, how many, and the best sellers. Owner only. */
create function public.shop_report(month date, branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  m_start date := date_trunc('month', shop_report.month)::date;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if shop_report.month is null then raise exception 'errors.invalidInput'; end if;
  return (
    with month_sales as (
      select * from public.sales s
      where s.gym_id = g.id and (shop_report.branch is null or s.branch_id = shop_report.branch)
        and s.sold_at >= m_start::timestamp at time zone g.timezone
        and s.sold_at < (m_start + interval '1 month')::timestamp at time zone g.timezone
    )
    select jsonb_build_object(
      'total', coalesce((select sum(total) from month_sales), 0),
      'sales', (select count(*) from month_sales),
      'products', coalesce((
        select jsonb_agg(jsonb_build_object('name', name, 'qty', qty, 'amount', amount) order by amount desc, name)
        from (
          select i.name, sum(i.qty)::integer as qty, sum(i.qty * i.price)::integer as amount
          from public.sale_items i join month_sales s on s.id = i.sale_id
          group by i.name order by amount desc, i.name limit 10
        ) x), '[]'::jsonb)
    )
  );
end $$;

revoke execute on function public.sell(jsonb, public.payment_method, uuid, uuid, timestamptz) from public, anon;
revoke execute on function public.undo_sale(uuid) from public, anon;
revoke execute on function public.restock_product(uuid, integer, integer) from public, anon;
revoke execute on function public.shop_report(date, uuid) from public, anon;
grant execute on function public.sell(jsonb, public.payment_method, uuid, uuid, timestamptz) to authenticated;
grant execute on function public.undo_sale(uuid) to authenticated;
grant execute on function public.restock_product(uuid, integer, integer) to authenticated;
grant execute on function public.shop_report(date, uuid) to authenticated;

-- ---------------------------------------------------------------- the cash drawer counts cash sales
alter table public.cash_closes add column shop_in integer not null default 0 check (shop_in >= 0);
alter table public.cash_closes add column sales integer not null default 0 check (sales >= 0);

create or replace function public.cash_drawer(at_branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  b uuid;
  s record;
  cash integer;
  n integer;
  shop integer;
  m integer;
begin
  if g is null or not private.is_gym_staff(g) then raise exception 'errors.notAllowed'; end if;
  b := coalesce(at_branch, private.first_branch(g));
  if not exists (select 1 from public.branches where id = b and gym_id = g) then raise exception 'errors.invalidInput'; end if;
  select * into s from private.cash_since(g, b);
  if not private.is_gym_owner(g) then
    return jsonb_build_object('branch_id', b, 'since', s.opened_at, 'closed_before', s.closed_by is not null,
      'last_by', (select name from public.profiles where id = s.closed_by));
  end if;
  select coalesce(sum(amount), 0), count(*) into cash, n from public.payments
  where branch_id = b and method = 'cash' and cash_close_id is null and paid_at >= s.floor_at;
  select coalesce(sum(total), 0), count(*) into shop, m from public.sales
  where branch_id = b and method = 'cash' and cash_close_id is null and sold_at >= s.floor_at;
  return jsonb_build_object('branch_id', b, 'since', s.opened_at, 'closed_before', s.closed_by is not null,
    'last_by', (select name from public.profiles where id = s.closed_by),
    'opening', s.opening, 'cash_in', cash, 'payments', n, 'shop_in', shop, 'sales', m);
end $$;

create or replace function public.close_cash(
  at_branch uuid, counted integer, taken integer default 0, paid_out jsonb default '[]', note text default '',
  request_id uuid default null
)
returns public.cash_closes
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  me uuid := private.my_profile_id();
  b uuid;
  s record;
  c public.cash_closes;
  item jsonb;
  out_total integer := 0;
  cash integer;
  n integer;
  shop integer;
  m integer;
  where_name text;
begin
  if g is null or not private.is_gym_staff(g) then raise exception 'errors.notAllowed'; end if;
  if close_cash.request_id is not null then
    select * into c from public.cash_closes x where x.request_id = close_cash.request_id and x.gym_id = g;
    if found then return c; end if;
  end if;
  b := coalesce(at_branch, private.first_branch(g));
  if not exists (select 1 from public.branches where id = b and gym_id = g) then raise exception 'errors.invalidInput'; end if;
  if close_cash.counted is null or close_cash.counted < 0 or close_cash.counted > 1000000000
     or coalesce(close_cash.taken, 0) < 0 or coalesce(close_cash.taken, 0) > close_cash.counted
     or length(coalesce(close_cash.note, '')) > 200
     or jsonb_typeof(coalesce(close_cash.paid_out, '[]')) <> 'array' or jsonb_array_length(coalesce(close_cash.paid_out, '[]')) > 10 then
    raise exception 'errors.invalidInput';
  end if;
  for item in select * from jsonb_array_elements(coalesce(close_cash.paid_out, '[]')) loop
    if jsonb_typeof(item->'amount') <> 'number' or (item->>'amount')::numeric <> floor((item->>'amount')::numeric)
       or (item->>'amount')::numeric not between 1 and 1000000000
       or coalesce(item->>'category', '') not in ('rent', 'salary', 'coach', 'electricity', 'fuel', 'water', 'equipment', 'repairs', 'marketing', 'stock', 'other')
       or length(coalesce(item->>'note', '')) > 200 then
      raise exception 'errors.invalidInput';
    end if;
    out_total := out_total + (item->>'amount')::integer;
  end loop;

  -- One close at a time per branch.
  perform pg_advisory_xact_lock(hashtextextended(b::text, 0));
  select * into s from private.cash_since(g, b);
  select coalesce(sum(amount), 0), count(*) into cash, n from public.payments
  where branch_id = b and method = 'cash' and cash_close_id is null and paid_at >= s.floor_at;
  select coalesce(sum(total), 0), count(*) into shop, m from public.sales
  where branch_id = b and method = 'cash' and cash_close_id is null and sold_at >= s.floor_at;

  insert into public.cash_closes (gym_id, branch_id, closed_by, opened_at, opening, cash_in, payments, shop_in, sales, paid_out, expected,
                                  counted, taken, note, request_id)
    values (g, b, me, s.opened_at, s.opening, cash, n, shop, m, out_total, s.opening + cash + shop - out_total, close_cash.counted,
            coalesce(close_cash.taken, 0), trim(coalesce(close_cash.note, '')), close_cash.request_id)
    returning * into c;
  update public.payments set cash_close_id = c.id
  where branch_id = b and method = 'cash' and cash_close_id is null and paid_at >= s.floor_at;
  update public.sales set cash_close_id = c.id
  where branch_id = b and method = 'cash' and cash_close_id is null and sold_at >= s.floor_at;
  insert into public.expenses (gym_id, branch_id, category, amount, spent_on, note, created_by, cash_close_id)
    select g, b, po.x->>'category', (po.x->>'amount')::integer, private.gym_today(g), trim(coalesce(po.x->>'note', '')), me, c.id
    from jsonb_array_elements(coalesce(close_cash.paid_out, '[]')) as po(x);

  -- The owner hears when a count does not match (unless they counted it themselves).
  if c.difference <> 0 then
    select name into where_name from public.branches where id = b;
    perform private.queue_push(
      array(select id from public.profiles where gym_id = g and role = 'owner' and id is distinct from me),
      case when c.difference < 0 then 'cashShort' else 'cashOver' end,
      jsonb_build_object('name', (select name from public.profiles where id = me), 'branch', where_name, 'path', '/owner/dashboard/cash'));
  end if;
  return c;
end $$;

-- ---------------------------------------------------------------- profit counts shop sales as income
create or replace function public.profit_report(month date, branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  m_start date := date_trunc('month', profit_report.month)::date;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if profit_report.month is null then raise exception 'errors.invalidInput'; end if;
  return jsonb_build_object(
    'months', (
      select jsonb_agg(jsonb_build_object(
        'month', to_char(s.m, 'YYYY-MM'),
        'income', coalesce((
          select sum(p.amount) from public.payments p
          where p.gym_id = g.id and (profit_report.branch is null or p.branch_id = profit_report.branch)
            and p.paid_at >= s.m::timestamp at time zone g.timezone
            and p.paid_at < (s.m + interval '1 month')::timestamp at time zone g.timezone), 0)
          + coalesce((
          select sum(x.total) from public.sales x
          where x.gym_id = g.id and (profit_report.branch is null or x.branch_id = profit_report.branch)
            and x.sold_at >= s.m::timestamp at time zone g.timezone
            and x.sold_at < (s.m + interval '1 month')::timestamp at time zone g.timezone), 0),
        'expenses', coalesce((
          select sum(e.amount) from public.expenses e
          where e.gym_id = g.id and (profit_report.branch is null or e.branch_id = profit_report.branch)
            and e.spent_on >= s.m and e.spent_on < s.m + interval '1 month'), 0)
      ) order by s.m)
      from generate_series(m_start - interval '5 months', m_start, interval '1 month') as s(m)
    ),
    'by_category', coalesce((
      select jsonb_agg(jsonb_build_object('category', category, 'amount', total) order by total desc, category)
      from (
        select category, sum(amount)::integer as total from public.expenses
        where gym_id = g.id and (profit_report.branch is null or branch_id = profit_report.branch)
          and spent_on >= m_start and spent_on < m_start + interval '1 month'
        group by category
      ) x), '[]'::jsonb),
    'shared', case when profit_report.branch is null then 0 else coalesce((
      select sum(amount) from public.expenses
      where gym_id = g.id and branch_id is null and spent_on >= m_start and spent_on < m_start + interval '1 month'), 0) end
  );
end $$;
