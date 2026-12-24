-- Staff attendance and salary. Front-desk staff clock in and out on their own phone by scanning the
-- branch's check-in QR (so they are at the gym). The owner sets each person's monthly salary and when
-- their shift starts; clocking in after that counts as late. The owner sees days, hours and late days
-- for the month and marks the salary paid, which adds it to expenses as a "salary" cost.

-- ---------------------------------------------------------------- pay and shift start
create table public.staff_pay (
  staff_id uuid primary key references public.profiles on delete cascade,
  gym_id uuid not null references public.gyms on delete cascade,
  salary integer check (salary between 0 and 100000000),
  -- When the shift starts, in the gym's time. Null: no start time, never late.
  shift_start time,
  updated_at timestamptz not null default now()
);
alter table public.staff_pay enable row level security;
create policy "staff pay: owner or self reads" on public.staff_pay for select to authenticated
  using ((select private.is_gym_owner(gym_id)) or staff_id = (select private.my_profile_id()));
revoke all on public.staff_pay from anon, authenticated;
grant select on public.staff_pay to authenticated;

/** The owner sets a staff member's monthly salary and shift start (either may be null). */
create function public.set_staff_pay(staff uuid, salary integer, shift_start time)
returns public.staff_pay
language plpgsql security definer set search_path = '' as $$
declare
  s public.profiles;
  r public.staff_pay;
begin
  select * into s from public.profiles where id = staff and role = 'staff';
  if not found or not private.is_gym_owner(s.gym_id) then raise exception 'errors.notAllowed'; end if;
  if set_staff_pay.salary is not null and set_staff_pay.salary not between 0 and 100000000 then raise exception 'errors.invalidInput'; end if;
  insert into public.staff_pay (staff_id, gym_id, salary, shift_start)
    values (s.id, s.gym_id, set_staff_pay.salary, set_staff_pay.shift_start)
  on conflict (staff_id) do update set salary = excluded.salary, shift_start = excluded.shift_start, updated_at = now()
  returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------- shifts
create table public.staff_shifts (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  staff_id uuid not null references public.profiles on delete cascade,
  branch_id uuid references public.branches on delete set null,
  clock_in timestamptz not null default now(),
  clock_out timestamptz,
  -- Minutes after the shift start, for the first shift of the day.
  late_minutes integer not null default 0 check (late_minutes >= 0),
  -- Left open on an earlier day and closed by the next clock-in: no hours counted.
  forgot boolean not null default false,
  check (clock_out is null or clock_out >= clock_in)
);
create index staff_shifts_staff on public.staff_shifts (staff_id, clock_in desc);
create index staff_shifts_gym on public.staff_shifts (gym_id, clock_in);
create unique index staff_shifts_one_open on public.staff_shifts (staff_id) where clock_out is null;
alter table public.staff_shifts enable row level security;
create policy "shift: owner or self reads" on public.staff_shifts for select to authenticated
  using ((select private.is_gym_owner(gym_id)) or staff_id = (select private.my_profile_id()));
revoke all on public.staff_shifts from anon, authenticated;
grant select on public.staff_shifts to authenticated;

/** A staff member clocks in with the branch's check-in code. */
create function public.clock_in(code text)
returns public.staff_shifts
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  g public.gyms;
  b uuid;
  open_shift public.staff_shifts;
  start_at time;
  local_now timestamp;
  late integer := 0;
  r public.staff_shifts;
begin
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found or p.role <> 'staff' then raise exception 'errors.notAllowed'; end if;
  select * into g from public.gyms where id = p.gym_id;
  select c.branch_id into b from public.gym_checkin_codes c
  where c.gym_id = p.gym_id and c.code = upper(regexp_replace(coalesce(clock_in.code, ''), '[\s-]', '', 'g'));
  if b is null then raise exception 'errors.wrongCheckInCode'; end if;
  local_now := now() at time zone g.timezone;
  select * into open_shift from public.staff_shifts where staff_id = p.id and clock_out is null;
  if found then
    if (open_shift.clock_in at time zone g.timezone)::date = local_now::date then raise exception 'errors.alreadyClockedIn'; end if;
    -- Forgot to clock out on an earlier day: close it without hours.
    update public.staff_shifts set clock_out = clock_in, forgot = true where id = open_shift.id;
  end if;
  select shift_start into start_at from public.staff_pay where staff_id = p.id;
  if start_at is not null and local_now::time > start_at and not exists (
    select 1 from public.staff_shifts s where s.staff_id = p.id and (s.clock_in at time zone g.timezone)::date = local_now::date) then
    late := least(floor(extract(epoch from (local_now::time - start_at)) / 60)::integer, 1440);
  end if;
  insert into public.staff_shifts (gym_id, staff_id, branch_id, late_minutes) values (p.gym_id, p.id, b, late)
    returning * into r;
  return r;
end $$;

/** A staff member clocks out of their open shift. */
create function public.clock_out()
returns public.staff_shifts
language plpgsql security definer set search_path = '' as $$
declare
  r public.staff_shifts;
begin
  update public.staff_shifts set clock_out = now()
   where staff_id = private.my_profile_id() and clock_out is null
  returning * into r;
  if not found then raise exception 'errors.notClockedIn'; end if;
  return r;
end $$;

-- ---------------------------------------------------------------- salary paid
create table public.salary_payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  staff_id uuid not null references public.profiles on delete cascade,
  -- The first day of the month it is for.
  month date not null check (extract(day from month) = 1),
  amount integer not null check (amount between 1 and 100000000),
  -- Deleting the expense takes the payment back.
  expense_id uuid not null unique references public.expenses on delete cascade,
  created_at timestamptz not null default now(),
  unique (staff_id, month)
);
alter table public.salary_payments enable row level security;
create policy "salary: owner or self reads" on public.salary_payments for select to authenticated
  using ((select private.is_gym_owner(gym_id)) or staff_id = (select private.my_profile_id()));
revoke all on public.salary_payments from anon, authenticated;
grant select on public.salary_payments to authenticated;

/** The owner pays a month's salary: it is added to expenses as a salary cost at the staff member's branch. */
create function public.pay_salary(staff uuid, month date, amount integer)
returns public.salary_payments
language plpgsql security definer set search_path = '' as $$
declare
  s public.profiles;
  m date := date_trunc('month', pay_salary.month)::date;
  e uuid;
  r public.salary_payments;
begin
  select * into s from public.profiles where id = staff and role = 'staff';
  if not found or not private.is_gym_owner(s.gym_id) then raise exception 'errors.notAllowed'; end if;
  if pay_salary.month is null or pay_salary.amount is null or pay_salary.amount not between 1 and 100000000 then
    raise exception 'errors.invalidInput';
  end if;
  if exists (select 1 from public.salary_payments where staff_id = s.id and salary_payments.month = m) then
    raise exception 'errors.salaryPaid';
  end if;
  insert into public.expenses (gym_id, branch_id, category, amount, spent_on, note)
    values (s.gym_id, s.branch_id, 'salary', pay_salary.amount, private.gym_today(s.gym_id), left(s.name || ' · ' || to_char(m, 'YYYY-MM'), 200))
    returning id into e;
  insert into public.salary_payments (gym_id, staff_id, month, amount, expense_id) values (s.gym_id, s.id, m, pay_salary.amount, e)
    returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------- the owner's month
/** Each staff member's month: days at work, minutes worked, late days, salary and whether it was paid. Owner only. */
create function public.staff_month(month date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  m date := date_trunc('month', staff_month.month)::date;
  m_from timestamptz;
  m_to timestamptz;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if staff_month.month is null then raise exception 'errors.invalidInput'; end if;
  m_from := m::timestamp at time zone g.timezone;
  m_to := (m + interval '1 month')::timestamp at time zone g.timezone;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'staff_id', s.id, 'name', s.name, 'branch_id', s.branch_id,
      'salary', pay.salary, 'shift_start', to_char(pay.shift_start, 'HH24:MI'),
      'days', (select count(distinct (x.clock_in at time zone g.timezone)::date) from public.staff_shifts x
               where x.staff_id = s.id and x.clock_in >= m_from and x.clock_in < m_to),
      'minutes', coalesce((select sum(floor(extract(epoch from (x.clock_out - x.clock_in)) / 60))::integer from public.staff_shifts x
               where x.staff_id = s.id and x.clock_in >= m_from and x.clock_in < m_to and x.clock_out is not null and not x.forgot), 0),
      'late_days', (select count(*) from public.staff_shifts x
               where x.staff_id = s.id and x.clock_in >= m_from and x.clock_in < m_to and x.late_minutes > 0),
      'on_shift', exists (select 1 from public.staff_shifts x where x.staff_id = s.id and x.clock_out is null),
      'paid', (select jsonb_build_object('amount', sp.amount, 'paid_at', sp.created_at) from public.salary_payments sp
               where sp.staff_id = s.id and sp.month = m)
    ) order by s.name)
    from public.profiles s left join public.staff_pay pay on pay.staff_id = s.id
    where s.gym_id = g.id and s.role = 'staff'), '[]'::jsonb);
end $$;

revoke execute on function public.set_staff_pay(uuid, integer, time) from public, anon;
revoke execute on function public.clock_in(text) from public, anon;
revoke execute on function public.clock_out() from public, anon;
revoke execute on function public.pay_salary(uuid, date, integer) from public, anon;
revoke execute on function public.staff_month(date) from public, anon;
grant execute on function public.set_staff_pay(uuid, integer, time) to authenticated;
grant execute on function public.clock_in(text) to authenticated;
grant execute on function public.clock_out() to authenticated;
grant execute on function public.pay_salary(uuid, date, integer) to authenticated;
grant execute on function public.staff_month(date) to authenticated;
