-- Day passes for walk-ins. The owner sets the passes the front desk sells to visitors who are not members:
-- a name, how many visits, how many days it lasts and the price ("Day pass", 1 visit, 1 day, 5,000 Ks;
-- "10 visits", 10 visits, 60 days, 40,000 Ks). The desk sells one with the visitor's name (and phone, if
-- they give it); the sale counts as the first visit. A pass with more visits is ticked off on later days.
--
-- A pass is sold as a shop sale with one line and no product, so it goes into the cash drawer, profit
-- and the shop's "sold today" like any sale, and taking the sale back also takes the pass back. The
-- owner's report shows passes sold, their income and visits, and how many visitors later became members
-- (matched by phone).

-- ---------------------------------------------------------------- the passes the gym sells
alter table public.gyms add column day_pass_options jsonb not null default '[]'
  check (jsonb_typeof(day_pass_options) = 'array' and jsonb_array_length(day_pass_options) <= 4);

/** Checks a list of passes: [{name, visits, days, price}], up to 4, names unique. */
create function private.valid_day_passes(options jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 4
    and not exists (
      select 1 from jsonb_array_elements(options) o
      where jsonb_typeof(o) <> 'object'
         or length(trim(coalesce(o->>'name', ''))) not between 1 and 40
         or jsonb_typeof(o->'visits') <> 'number' or (o->>'visits')::numeric <> floor((o->>'visits')::numeric) or (o->>'visits')::numeric not between 1 and 100
         or jsonb_typeof(o->'days') <> 'number' or (o->>'days')::numeric <> floor((o->>'days')::numeric) or (o->>'days')::numeric not between 1 and 365
         or jsonb_typeof(o->'price') <> 'number' or (o->>'price')::numeric <> floor((o->>'price')::numeric) or (o->>'price')::numeric not between 1 and 100000000
         -- One visit a day, so the visits must fit in the days.
         or (o->>'visits')::integer > (o->>'days')::integer)
    and (select count(distinct lower(trim(o->>'name'))) from jsonb_array_elements(options) o) = jsonb_array_length(options)
$$;

/** The owner sets the passes the front desk sells ([] for none). */
create function public.set_day_pass_options(options jsonb)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if set_day_pass_options.options is null or not private.valid_day_passes(set_day_pass_options.options) then
    raise exception 'errors.invalidInput';
  end if;
  update public.gyms set day_pass_options = (
      select coalesce(jsonb_agg(jsonb_build_object('name', trim(o->>'name'), 'visits', (o->>'visits')::integer,
        'days', (o->>'days')::integer, 'price', (o->>'price')::integer)), '[]'::jsonb)
      from jsonb_array_elements(set_day_pass_options.options) o)
    where id = g.id returning * into g;
  return g;
end $$;

-- ---------------------------------------------------------------- passes sold
create table public.day_passes (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  branch_id uuid references public.branches on delete set null,
  -- Taking the sale back takes the pass back.
  sale_id uuid not null unique references public.sales on delete cascade,
  sold_by uuid references public.profiles on delete set null,
  -- The pass as it was sold.
  pass text not null,
  visits integer not null check (visits between 1 and 100),
  price integer not null check (price >= 1),
  name text not null check (length(trim(name)) between 1 and 60),
  phone text not null default '' check (length(phone) <= 20),
  phone_key text generated always as (private.phone_key(phone)) stored,
  -- The last day it can be used (the gym's date).
  last_day date not null,
  used integer not null default 1 check (used between 0 and visits),
  created_at timestamptz not null default now(),
  request_id uuid unique
);
create index day_passes_gym on public.day_passes (gym_id, created_at desc);
create index day_passes_phone on public.day_passes (gym_id, phone_key) where phone_key <> '';

create table public.day_pass_visits (
  id uuid primary key default gen_random_uuid(),
  pass_id uuid not null references public.day_passes on delete cascade,
  gym_id uuid not null references public.gyms on delete cascade,
  branch_id uuid references public.branches on delete set null,
  at timestamptz not null default now(),
  by_id uuid references public.profiles on delete set null,
  request_id uuid unique
);
create index day_pass_visits_pass on public.day_pass_visits (pass_id, at desc);
create index day_pass_visits_gym on public.day_pass_visits (gym_id, at desc);

alter table public.day_passes enable row level security;
alter table public.day_pass_visits enable row level security;
create policy "day pass: the desk reads" on public.day_passes for select to authenticated using ((select private.is_gym_staff(gym_id)));
create policy "day pass visit: the desk reads" on public.day_pass_visits for select to authenticated using ((select private.is_gym_staff(gym_id)));
revoke all on public.day_passes, public.day_pass_visits from anon, authenticated;
grant select on public.day_passes, public.day_pass_visits to authenticated;
create trigger day_passes_locked before insert or update or delete on public.day_passes
  for each row execute function private.block_locked_gym('gym_id');
create trigger day_pass_visits_locked before insert or update or delete on public.day_pass_visits
  for each row execute function private.block_locked_gym('gym_id');

-- ---------------------------------------------------------------- selling and using
/**
 * The front desk sells the pass named `pass` to a visitor, paid by `method`. The sale is the first visit.
 * Takes a request id and the time it happened, like other desk actions, for passes sold offline.
 */
create function public.sell_day_pass(
  pass text, name text, phone text, method public.payment_method, at_branch uuid default null,
  request_id uuid default null, happened_at timestamptz default null
)
returns public.day_passes
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
  me uuid := private.my_profile_id();
  opt jsonb;
  t timestamptz;
  s public.sales;
  dp public.day_passes;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_staff(g.id) then raise exception 'errors.notAllowed'; end if;
  if sell_day_pass.request_id is not null then
    select * into dp from public.day_passes x where x.request_id = sell_day_pass.request_id and x.gym_id = g.id;
    if found then return dp; end if;
  end if;
  select o into opt from jsonb_array_elements(g.day_pass_options) o where o->>'name' = sell_day_pass.pass;
  if opt is null then raise exception 'errors.passNotSold'; end if;
  if length(trim(coalesce(sell_day_pass.name, ''))) not between 1 and 60 then raise exception 'errors.invalidInput'; end if;
  -- A phone is optional; given, it must be a Myanmar mobile number (like the app checks it).
  if trim(coalesce(sell_day_pass.phone, '')) <> '' and private.phone_key(sell_day_pass.phone) !~ '^959[0-9]{7,9}$' then
    raise exception 'errors.invalidPhone';
  end if;
  t := private.desk_time(sell_day_pass.happened_at);

  insert into public.sales (gym_id, branch_id, sold_by, method, total, sold_at)
    values (g.id, sell_day_pass.at_branch, me, sell_day_pass.method, (opt->>'price')::integer, t)
    returning * into s;
  insert into public.sale_items (sale_id, product_id, name, price, qty) values (s.id, null, opt->>'name', (opt->>'price')::integer, 1);
  insert into public.day_passes (gym_id, branch_id, sale_id, sold_by, pass, visits, price, name, phone, last_day, used, created_at, request_id)
    values (g.id, s.branch_id, s.id, me, opt->>'name', (opt->>'visits')::integer, (opt->>'price')::integer,
            trim(sell_day_pass.name), trim(coalesce(sell_day_pass.phone, '')),
            (t at time zone g.timezone)::date + (opt->>'days')::integer - 1, 1, t, sell_day_pass.request_id)
    returning * into dp;
  insert into public.day_pass_visits (pass_id, gym_id, branch_id, at, by_id) values (dp.id, g.id, s.branch_id, t, me);
  return dp;
end $$;

/** A visitor with a pass of several visits comes back: one visit, once a day, until it is used up or ends. */
create function public.use_day_pass(pass_id uuid, at_branch uuid default null, request_id uuid default null, happened_at timestamptz default null)
returns public.day_passes
language plpgsql security definer set search_path = '' as $$
declare
  dp public.day_passes;
  tz text;
  t timestamptz;
  b uuid;
begin
  if use_day_pass.request_id is not null and exists (select 1 from public.day_pass_visits v where v.request_id = use_day_pass.request_id) then
    select * into dp from public.day_passes where id = use_day_pass.pass_id;
    return dp;
  end if;
  select * into dp from public.day_passes where id = use_day_pass.pass_id for update;
  if not found or not private.is_gym_staff(dp.gym_id) then raise exception 'errors.notFound'; end if;
  select timezone into tz from public.gyms where id = dp.gym_id;
  t := private.desk_time(use_day_pass.happened_at);
  if (t at time zone tz)::date > dp.last_day then raise exception 'errors.passEnded'; end if;
  if dp.used >= dp.visits then raise exception 'errors.passUsedUp'; end if;
  if exists (select 1 from public.day_pass_visits v where v.pass_id = dp.id and (v.at at time zone tz)::date = (t at time zone tz)::date) then
    raise exception 'errors.alreadyCheckedIn';
  end if;
  b := coalesce(use_day_pass.at_branch, (select branch_id from public.profiles where id = private.my_profile_id()), dp.branch_id);
  if b is not null and not exists (select 1 from public.branches where id = b and gym_id = dp.gym_id) then raise exception 'errors.invalidInput'; end if;
  insert into public.day_pass_visits (pass_id, gym_id, branch_id, at, by_id, request_id)
    values (dp.id, dp.gym_id, b, t, private.my_profile_id(), use_day_pass.request_id);
  update public.day_passes set used = used + 1 where id = dp.id returning * into dp;
  return dp;
end $$;

/**
 * The month's day passes for the owner: passes sold, their income, visits, and visitors who later became
 * members (a member with the same phone who joined after the pass was sold).
 */
create function public.day_pass_report(month date, branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  m_start date := date_trunc('month', day_pass_report.month)::date;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if day_pass_report.month is null then raise exception 'errors.invalidInput'; end if;
  return (
    with sold as (
      select * from public.day_passes d
      where d.gym_id = g.id and (day_pass_report.branch is null or d.branch_id = day_pass_report.branch)
        and d.created_at >= m_start::timestamp at time zone g.timezone
        and d.created_at < (m_start + interval '1 month')::timestamp at time zone g.timezone
    )
    select jsonb_build_object(
      'sold', (select count(*) from sold),
      'income', coalesce((select sum(price) from sold), 0),
      'visits', (
        select count(*) from public.day_pass_visits v
        where v.gym_id = g.id and (day_pass_report.branch is null or v.branch_id = day_pass_report.branch)
          and v.at >= m_start::timestamp at time zone g.timezone
          and v.at < (m_start + interval '1 month')::timestamp at time zone g.timezone),
      'visitors', (select count(distinct case when phone_key <> '' then phone_key else id::text end) from sold),
      'joined', (
        select count(distinct s.phone_key) from sold s
        join public.profiles p on p.gym_id = g.id and p.role = 'member' and p.phone_key = s.phone_key and p.created_at > s.created_at
        where s.phone_key <> ''),
      'by_pass', coalesce((
        select jsonb_agg(jsonb_build_object('pass', pass, 'sold', n, 'amount', amount) order by amount desc, pass)
        from (select pass, count(*)::integer as n, sum(price)::integer as amount from sold group by pass) x), '[]'::jsonb)
    )
  );
end $$;

revoke execute on function private.valid_day_passes(jsonb) from public, anon;
revoke execute on function public.set_day_pass_options(jsonb) from public, anon;
revoke execute on function public.sell_day_pass(text, text, text, public.payment_method, uuid, uuid, timestamptz) from public, anon;
revoke execute on function public.use_day_pass(uuid, uuid, uuid, timestamptz) from public, anon;
revoke execute on function public.day_pass_report(date, uuid) from public, anon;
grant execute on function public.set_day_pass_options(jsonb) to authenticated;
grant execute on function public.sell_day_pass(text, text, text, public.payment_method, uuid, uuid, timestamptz) to authenticated;
grant execute on function public.use_day_pass(uuid, uuid, uuid, timestamptz) to authenticated;
grant execute on function public.day_pass_report(date, uuid) to authenticated;
