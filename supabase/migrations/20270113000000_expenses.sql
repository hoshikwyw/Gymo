-- Expenses and profit. The owner records what the gym spends (rent, salaries, coach pay, electricity,
-- generator fuel and so on), for the whole gym or one branch. Costs that come every month (rent,
-- salaries) are set up once: on their day each month the expense is added by itself, and deleting
-- one month's leaves the rest alone. The monthly report then shows profit: income minus expenses, by
-- category, and the last six months. Like the other business numbers, all of it is the owner's only.

create table public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  -- Null: the whole gym (shared by its branches).
  branch_id uuid references public.branches on delete set null,
  category text not null check (category in ('rent', 'salary', 'coach', 'electricity', 'fuel', 'water', 'equipment', 'repairs', 'marketing', 'other')),
  amount integer not null check (amount between 1 and 1000000000),
  note text not null default '' check (length(note) <= 200),
  -- Day of the month it is added (up to 28, so every month has it).
  day integer not null check (day between 1 and 28),
  -- First day of the month whose expense was added last.
  last_month date,
  created_at timestamptz not null default clock_timestamp()
);
create index recurring_expenses_gym on public.recurring_expenses (gym_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  branch_id uuid references public.branches on delete set null,
  category text not null check (category in ('rent', 'salary', 'coach', 'electricity', 'fuel', 'water', 'equipment', 'repairs', 'marketing', 'other')),
  amount integer not null check (amount between 1 and 1000000000),
  spent_on date not null,
  note text not null default '' check (length(note) <= 200),
  -- The monthly cost it came from, if any.
  recurring_id uuid references public.recurring_expenses on delete set null,
  created_by uuid references public.profiles on delete set null default private.my_profile_id(),
  created_at timestamptz not null default clock_timestamp()
);
create index expenses_gym on public.expenses (gym_id, spent_on);

-- A branch must be the gym's own.
create function private.check_expense_branch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.branch_id is not null and not exists (select 1 from public.branches where id = new.branch_id and gym_id = new.gym_id) then
    raise exception 'errors.invalidInput';
  end if;
  return new;
end $$;
revoke execute on function private.check_expense_branch() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['expenses', 'recurring_expenses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%s: owner reads" on public.%I for select to authenticated using ((select private.is_gym_owner(gym_id)))', t, t);
    execute format('create policy "%s: owner adds" on public.%I for insert to authenticated with check ((select private.is_gym_owner(gym_id)))', t, t);
    execute format('create policy "%s: owner edits" on public.%I for update to authenticated using ((select private.is_gym_owner(gym_id))) with check ((select private.is_gym_owner(gym_id)))', t, t);
    execute format('create policy "%s: owner deletes" on public.%I for delete to authenticated using ((select private.is_gym_owner(gym_id)))', t, t);
    -- New tables come with every right; give back only these (and the columns below).
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, delete on public.%I to authenticated', t);
    execute format('create trigger %I before insert or update or delete on public.%I for each row execute function private.block_locked_gym(''gym_id'')', t || '_locked', t);
    execute format('create trigger %I before insert or update of branch_id, gym_id on public.%I for each row execute function private.check_expense_branch()', t || '_branch', t);
  end loop;
end $$;
-- Who added it, which monthly cost it came from and when that last ran are set by the database.
grant insert (gym_id, branch_id, category, amount, spent_on, note) on public.expenses to authenticated;
grant update (branch_id, category, amount, spent_on, note) on public.expenses to authenticated;
grant insert (gym_id, branch_id, category, amount, note, day) on public.recurring_expenses to authenticated;
grant update (branch_id, category, amount, note, day) on public.recurring_expenses to authenticated;

-- ---------------------------------------------------------------- monthly costs
-- Adds this month's expense for each monthly cost whose day has come (in the gym's time zone) and that
-- was not added yet. Runs every day, and right after a monthly cost is set up.
create function private.add_due_expenses(only_gym uuid default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  m date;
  n integer := 0;
begin
  for r in
    select x.*, private.gym_today(x.gym_id) as today
    from public.recurring_expenses x
    where (only_gym is null or x.gym_id = only_gym) and private.gym_status(x.gym_id) <> 'locked'
    for update of x skip locked
  loop
    m := date_trunc('month', r.today)::date;
    if (r.last_month is null or r.last_month < m) and extract(day from r.today) >= r.day then
      insert into public.expenses (gym_id, branch_id, category, amount, spent_on, note, recurring_id, created_by)
        values (r.gym_id, r.branch_id, r.category, r.amount, m + r.day - 1, r.note, r.id, null);
      update public.recurring_expenses set last_month = m where id = r.id;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function private.add_due_expenses(uuid) from public, anon, authenticated;

create function private.recurring_expense_added() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.add_due_expenses(new.gym_id);
  return null;
end $$;
revoke execute on function private.recurring_expense_added() from public, anon, authenticated;
create trigger recurring_expenses_added after insert on public.recurring_expenses
  for each row execute function private.recurring_expense_added();

-- ---------------------------------------------------------------- profit
-- The month's expenses by category, and income and expenses for the six months up to it. With a
-- branch: that branch's payments and expenses, plus what the whole gym spent (`shared`), not split.
create function public.profit_report(month date, branch uuid default null)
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
            and p.paid_at < (s.m + interval '1 month')::timestamp at time zone g.timezone), 0),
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
revoke execute on function public.profit_report(date, uuid) from public, anon;
grant execute on function public.profit_report(date, uuid) to authenticated;

select cron.schedule('gymo-monthly-expenses', '15 0 * * *', 'select private.add_due_expenses()');
