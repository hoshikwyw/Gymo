-- Daily cash close. At the end of a shift the front desk counts the cash drawer without seeing what it
-- should hold (a blind count). The database works that out: what was left in the drawer at the last
-- close, plus the cash payments recorded at that branch since, minus what was paid out of the drawer
-- (those become expenses). The desk then sees whether the count matched; the owner sees every close,
-- who did it, and any money short or over, and gets a push when a count does not match.
--
-- A close takes every cash payment at its branch that no close has taken yet, so a payment the front
-- desk saved offline and sent late goes into the next close instead of being missed.

create table public.cash_closes (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  branch_id uuid not null references public.branches on delete cascade,
  closed_by uuid references public.profiles on delete set null,
  -- The last close at this branch, or the start of the day for the first one.
  opened_at timestamptz not null,
  closed_at timestamptz not null default clock_timestamp(),
  -- Left in the drawer by the last close.
  opening integer not null check (opening >= 0),
  -- The cash payments this close took, and how many.
  cash_in integer not null check (cash_in >= 0),
  payments integer not null check (payments >= 0),
  -- Paid out of the drawer during the shift (also added as expenses).
  paid_out integer not null default 0 check (paid_out >= 0),
  expected integer not null,
  counted integer not null check (counted between 0 and 1000000000),
  difference integer generated always as (counted - expected) stored,
  -- Taken out of the drawer (to the owner or the bank); the rest stays for the next shift.
  taken integer not null default 0 check (taken >= 0 and taken <= counted),
  note text not null default '' check (length(note) <= 200),
  request_id uuid unique
);
create index cash_closes_branch on public.cash_closes (branch_id, closed_at desc);
create index cash_closes_gym on public.cash_closes (gym_id, closed_at desc);

alter table public.payments add column cash_close_id uuid references public.cash_closes on delete set null;
create index payments_open_cash on public.payments (branch_id, paid_at) where method = 'cash' and cash_close_id is null;
alter table public.expenses add column cash_close_id uuid references public.cash_closes on delete set null;

-- The owner sees every close; the front desk sees the ones they did. Only close_cash() writes.
alter table public.cash_closes enable row level security;
create policy "cash close: owner, or who closed it" on public.cash_closes for select to authenticated
  using ((select private.is_gym_owner(gym_id)) or closed_by = (select private.my_profile_id()));
revoke all on public.cash_closes from anon, authenticated;
grant select on public.cash_closes to authenticated;
create trigger cash_closes_locked before insert or update or delete on public.cash_closes
  for each row execute function private.block_locked_gym('gym_id');

-- ---------------------------------------------------------------- the drawer now
-- Where the next close at a branch starts. The first close at a branch counts from the start of the
-- day; after that, every cash payment not taken yet (even one dated before the last close).
create function private.cash_since(g uuid, b uuid) returns table (opened_at timestamptz, opening integer, closed_by uuid, floor_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select coalesce(last.closed_at, (private.gym_today(g)::timestamp at time zone gy.timezone)),
         coalesce(last.counted - last.taken, 0),
         last.closed_by,
         coalesce(first.opened_at, (private.gym_today(g)::timestamp at time zone gy.timezone))
  from public.gyms gy
  left join lateral (select * from public.cash_closes c where c.branch_id = b order by c.closed_at desc limit 1) last on true
  left join lateral (select c.opened_at from public.cash_closes c where c.branch_id = b order by c.closed_at limit 1) first on true
  where gy.id = g
$$;
revoke execute on function private.cash_since(uuid, uuid) from public, anon, authenticated;

/**
 * The drawer at a branch since its last close: when that was and who did it, for everyone at the desk.
 * The money in it (what was left, cash taken since, how many payments) only for the owner: the front
 * desk counts without knowing what to expect.
 */
create function public.cash_drawer(at_branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  b uuid;
  s record;
  cash integer;
  n integer;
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
  return jsonb_build_object('branch_id', b, 'since', s.opened_at, 'closed_before', s.closed_by is not null,
    'last_by', (select name from public.profiles where id = s.closed_by),
    'opening', s.opening, 'cash_in', cash, 'payments', n);
end $$;

-- ---------------------------------------------------------------- closing
/**
 * The front desk (or the owner) closes the drawer at a branch: what they counted, what they take out,
 * and what was paid out of it during the shift ([{category, amount, note}], up to 10, added as
 * expenses). Sending the same request id again returns the first close.
 */
create function public.close_cash(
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
       or coalesce(item->>'category', '') not in ('rent', 'salary', 'coach', 'electricity', 'fuel', 'water', 'equipment', 'repairs', 'marketing', 'other')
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

  insert into public.cash_closes (gym_id, branch_id, closed_by, opened_at, opening, cash_in, payments, paid_out, expected, counted, taken, note, request_id)
    values (g, b, me, s.opened_at, s.opening, cash, n, out_total, s.opening + cash - out_total, close_cash.counted,
            coalesce(close_cash.taken, 0), trim(coalesce(close_cash.note, '')), close_cash.request_id)
    returning * into c;
  update public.payments set cash_close_id = c.id
  where branch_id = b and method = 'cash' and cash_close_id is null and paid_at >= s.floor_at;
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

revoke execute on function public.cash_drawer(uuid) from public, anon;
revoke execute on function public.close_cash(uuid, integer, integer, jsonb, text, uuid) from public, anon;
grant execute on function public.cash_drawer(uuid) to authenticated;
grant execute on function public.close_cash(uuid, integer, integer, jsonb, text, uuid) to authenticated;
