-- Branches: one gym (one owner, one Gymo plan, one join code) with several places to train.
--
-- * Every gym has at least one branch. Existing gyms get one now, named after the gym, with its
--   address and phone; new gyms get one when they are created.
-- * A member's membership works at every branch. Members and front-desk staff have a home branch
--   (profiles.branch_id): lists and Home open on it, and staff record at it.
-- * Check-ins and payments remember the branch where they happened, for the branch's numbers.
--   Each branch has its own check-in QR code, so a QR check-in knows where it was.
-- * A second branch needs the Big gym plan ("multi").

-- ---------------------------------------------------------------- the table
create table public.branches (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  address text not null default '' check (length(address) <= 200),
  phone text not null default '' check (length(phone) <= 40),
  created_at timestamptz not null default now()
);
create index branches_gym on public.branches (gym_id, created_at);

alter table public.branches enable row level security;
-- Everyone in the gym sees its branches (members see where they can train). Written by the functions below.
create policy "branch: gym reads" on public.branches for select to authenticated
  using (gym_id = (select private.my_gym_id()));

create trigger branches_locked before insert or update or delete on public.branches
  for each row execute function private.block_locked_gym('gym_id');

/** The gym's first branch: where things go when nothing says otherwise. */
create function private.first_branch(g uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.branches where gym_id = g order by created_at, id limit 1
$$;
revoke execute on function private.first_branch(uuid) from public, anon, authenticated;

insert into public.branches (gym_id, name, address, phone, created_at)
  select id, name, address, phone, created_at from public.gyms;

-- ---------------------------------------------------------------- where things happen
alter table public.profiles add column branch_id uuid references public.branches on delete set null;
alter table public.check_ins add column branch_id uuid references public.branches on delete set null;
alter table public.payments add column branch_id uuid references public.branches on delete set null;
create index profiles_branch on public.profiles (branch_id);
create index check_ins_branch on public.check_ins (branch_id, at);
create index payments_branch on public.payments (branch_id, paid_at);

-- Everything so far happened at the one branch each gym had. (Owners have no home branch.)
-- The guard and lock triggers are for people, and this runs as the migration, so they let it through.
update public.profiles p set branch_id = private.first_branch(p.gym_id) where role <> 'owner';
update public.check_ins c set branch_id = private.first_branch(c.gym_id);
update public.payments x set branch_id = private.first_branch(x.gym_id);

/**
 * Fills in the branch when none was given, and refuses a branch of another gym.
 * A front-desk person's work goes to their branch; a member's check-in or payment to the member's
 * home branch; anything else to the gym's first branch. Owners have no home branch.
 */
create function private.fill_branch() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mine public.profiles;
  member_branch uuid;
begin
  -- (Nested: PL/pgSQL would read new.role on every table otherwise.)
  if tg_table_name = 'profiles' then
    if new.role = 'owner' then
      new.branch_id := null;
      return new;
    end if;
  end if;
  if new.branch_id is null and (tg_op = 'INSERT' or tg_table_name <> 'profiles') then
    select * into mine from public.profiles where auth_user_id = auth.uid();
    if tg_table_name in ('check_ins', 'payments') then
      select branch_id into member_branch from public.profiles where id = new.member_id;
    end if;
    new.branch_id := coalesce(
      case when mine.role = 'staff' and mine.gym_id = new.gym_id then mine.branch_id end,
      member_branch,
      private.first_branch(new.gym_id));
  end if;
  if new.branch_id is not null
     and not exists (select 1 from public.branches where id = new.branch_id and gym_id = new.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  return new;
end $$;
revoke execute on function private.fill_branch() from public, anon, authenticated;

create trigger profiles_branch before insert or update of branch_id, role on public.profiles
  for each row execute function private.fill_branch();
create trigger check_ins_branch before insert or update of branch_id on public.check_ins
  for each row execute function private.fill_branch();
create trigger payments_branch before insert or update of branch_id on public.payments
  for each row execute function private.fill_branch();

-- Members can't move themselves: only the owner and the front desk change a home branch.
-- (Same as before, plus branch_id.)
create or replace function private.guard_profile_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.id <> old.id or new.gym_id <> old.gym_id or new.role <> old.role
     or new.auth_user_id is distinct from old.auth_user_id
     or new.membership_end is distinct from old.membership_end
     or new.must_change_password is distinct from old.must_change_password
     or new.paused_until is distinct from old.paused_until
     or new.created_at <> old.created_at then
    raise exception 'errors.notAllowed';
  end if;
  if (new.plan_id is distinct from old.plan_id or new.plan_day <> old.plan_day
      or new.branch_id is distinct from old.branch_id)
     and not private.is_gym_staff(old.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- a check-in code per branch
alter table public.gym_checkin_codes add column branch_id uuid references public.branches on delete cascade;
update public.gym_checkin_codes c set branch_id = private.first_branch(c.gym_id);
alter table public.gym_checkin_codes drop constraint gym_checkin_codes_pkey;
alter table public.gym_checkin_codes alter column branch_id set not null;
alter table public.gym_checkin_codes add primary key (branch_id);
create index gym_checkin_codes_gym on public.gym_checkin_codes (gym_id);

-- A new gym gets its first branch, and that branch its code.
create or replace function private.gym_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  b uuid;
begin
  insert into public.branches (gym_id, name, address, phone) values (new.id, new.name, new.address, new.phone)
    returning id into b;
  insert into public.gym_checkin_codes (gym_id, branch_id, code) values (new.id, b, private.new_checkin_code());
  return new;
end $$;

-- The member checks in with a branch's code: the visit counts at that branch.
create or replace function public.check_in(code text)
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  b uuid;
  refusal text;
  ci public.check_ins;
begin
  -- Locking the profile row stops two quick scans from checking in twice.
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found or p.role <> 'member' then raise exception 'errors.notAllowed'; end if;
  refusal := private.training_refusal(p);
  if refusal is not null then raise exception using message = refusal; end if;
  select c.branch_id into b from public.gym_checkin_codes c
  where c.gym_id = p.gym_id and c.code = upper(regexp_replace(coalesce(check_in.code, ''), '[\s-]', '', 'g'));
  if b is null then raise exception 'errors.wrongCheckInCode'; end if;
  ci := private.record_check_in(p);
  update public.check_ins set branch_id = b where id = ci.id returning * into ci;
  return ci;
end $$;

-- The front desk checks a member in by hand, at the branch they are at (default: theirs, or the member's).
drop function public.owner_check_in(uuid);
create function public.owner_check_in(member_id uuid, at_branch uuid default null)
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare
  ci public.check_ins := private.record_check_in(private.front_desk_member(owner_check_in.member_id));
begin
  if at_branch is not null then
    update public.check_ins set branch_id = at_branch where id = ci.id returning * into ci;
  end if;
  return ci;
end $$;
revoke execute on function public.owner_check_in(uuid, uuid) from public, anon;
grant execute on function public.owner_check_in(uuid, uuid) to authenticated;

-- The owner replaces one branch's code; its old QR stops working at once.
drop function public.rotate_checkin_code();
create function public.rotate_checkin_code(branch uuid default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  new_code text;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  update public.gym_checkin_codes
     set code = private.new_checkin_code(), updated_at = now()
   where gym_id = g and branch_id = coalesce(rotate_checkin_code.branch, private.first_branch(g))
  returning code into new_code;
  if new_code is null then raise exception 'errors.notFound'; end if;
  return new_code;
end $$;
revoke execute on function public.rotate_checkin_code(uuid) from public, anon;
grant execute on function public.rotate_checkin_code(uuid) to authenticated;

-- A payment is recorded at the branch the front desk is at (default: theirs, or the member's).
drop function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean);
create function public.renew_membership(
  member_id uuid, months integer, amount integer, method public.payment_method, proof text default null,
  transaction_no text default null, allow_repeat boolean default false, at_branch uuid default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(renew_membership.member_id);
  no text := case when renew_membership.method <> 'cash' then private.clean_transaction_no(renew_membership.transaction_no) end;
begin
  if renew_membership.months is null or renew_membership.months not between 1 and 36
     or renew_membership.amount is null or renew_membership.amount < 0 then
    raise exception 'errors.invalidInput';
  end if;
  if proof is not null then perform private.check_proof(proof); end if;
  if not coalesce(allow_repeat, false) and exists (
    select 1 from public.payments x
    where x.gym_id = p.gym_id and x.method = renew_membership.method and x.transaction_no = no
  ) then
    raise exception 'errors.transactionUsed';
  end if;
  update public.profiles
     set membership_end = greatest(coalesce(p.membership_end, now()), now())
                          + make_interval(months => renew_membership.months)
   where id = p.id
  returning * into p;
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path, transaction_no, branch_id)
    values (p.gym_id, p.id, renew_membership.amount, renew_membership.method, renew_membership.months, proof, no, at_branch);
  return p;
end $$;
revoke execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid) from public, anon;
grant execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid) to authenticated;

-- ---------------------------------------------------------------- managing branches (owner)
create function public.add_branch(name text, address text default '', phone text default '')
returns public.branches
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
  b public.branches;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if coalesce(trim(add_branch.name), '') = '' then raise exception 'errors.required'; end if;
  -- Several branches are part of the Big gym plan.
  if g.plan <> 'multi' and exists (select 1 from public.branches where gym_id = g.id) then
    raise exception 'errors.branchesNeedPlan';
  end if;
  insert into public.branches (gym_id, name, address, phone)
    values (g.id, trim(add_branch.name), trim(coalesce(add_branch.address, '')), trim(coalesce(add_branch.phone, '')))
    returning * into b;
  insert into public.gym_checkin_codes (gym_id, branch_id, code) values (g.id, b.id, private.new_checkin_code());
  return b;
end $$;

create function public.update_branch(branch uuid, name text, address text default '', phone text default '')
returns public.branches
language plpgsql security definer set search_path = '' as $$
declare
  b public.branches;
begin
  if coalesce(trim(update_branch.name), '') = '' then raise exception 'errors.required'; end if;
  update public.branches
     set name = trim(update_branch.name), address = trim(coalesce(update_branch.address, '')),
         phone = trim(coalesce(update_branch.phone, ''))
   where id = update_branch.branch and private.is_gym_owner(gym_id)
  returning * into b;
  if b.id is null then raise exception 'errors.notAllowed'; end if;
  return b;
end $$;

/** Removes a branch. Its members, staff, visits and payments move to another branch, so nothing is lost. */
create function public.remove_branch(branch uuid, move_to uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.branches;
begin
  select * into b from public.branches where id = remove_branch.branch;
  if b.id is null or not private.is_gym_owner(b.gym_id) or remove_branch.move_to = b.id
     or not exists (select 1 from public.branches where id = remove_branch.move_to and gym_id = b.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  update public.profiles set branch_id = remove_branch.move_to where branch_id = b.id;
  update public.check_ins set branch_id = remove_branch.move_to where branch_id = b.id;
  update public.payments set branch_id = remove_branch.move_to where branch_id = b.id;
  delete from public.branches where id = b.id;
  return b.id;
end $$;

revoke execute on function public.add_branch(text, text, text) from public, anon;
revoke execute on function public.update_branch(uuid, text, text, text) from public, anon;
revoke execute on function public.remove_branch(uuid, uuid) from public, anon;
grant execute on function public.add_branch(text, text, text) to authenticated;
grant execute on function public.update_branch(uuid, text, text, text) to authenticated;
grant execute on function public.remove_branch(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- the monthly report, per branch
-- Same as before, with an optional branch: income and visits at that branch, and members whose
-- home branch it is. Without one, the whole gym.
drop function public.gym_report(date);
create function public.gym_report(month date, branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  m_start date := date_trunc('month', gym_report.month)::date;
  m_end date := (date_trunc('month', gym_report.month) + interval '1 month')::date;
  p_start date := (date_trunc('month', gym_report.month) - interval '1 month')::date;
  t_start timestamptz;
  t_end timestamptz;
  t_prev timestamptz;
  result jsonb;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if gym_report.month is null then raise exception 'errors.invalidInput'; end if;
  t_start := m_start::timestamp at time zone g.timezone;
  t_end := m_end::timestamp at time zone g.timezone;
  t_prev := p_start::timestamp at time zone g.timezone;

  with pay as (
    select amount, method, paid_at from public.payments
    where gym_id = g.id and paid_at >= t_prev and paid_at < t_end
      and (gym_report.branch is null or branch_id = gym_report.branch)
  ),
  ci as (
    select member_id, at at time zone g.timezone as local_at from public.check_ins
    where gym_id = g.id and at >= t_start and at < t_end
      and (gym_report.branch is null or branch_id = gym_report.branch)
  )
  select jsonb_build_object(
    'income', coalesce((select sum(amount) from pay where paid_at >= t_start), 0),
    'income_prev', coalesce((select sum(amount) from pay where paid_at < t_start), 0),
    'payments', (select count(*) from pay where paid_at >= t_start),
    'by_method', coalesce((
      select jsonb_agg(jsonb_build_object('method', method, 'amount', total, 'count', n) order by total desc, method)
      from (select method, sum(amount) as total, count(*) as n from pay where paid_at >= t_start group by method) x
    ), '[]'::jsonb),
    'new_members', (
      select count(*) from public.profiles
      where gym_id = g.id and role = 'member' and created_at >= t_start and created_at < t_end
        and (gym_report.branch is null or branch_id = gym_report.branch)
    ),
    'visits', (select count(*) from ci),
    'visitors', (select count(distinct member_id) from ci where member_id is not null),
    'by_day', (
      select jsonb_agg(coalesce(v.n, 0) order by d)
      from generate_series(m_start, m_end - 1, interval '1 day') as d
      left join (select local_at::date as day, count(*) as n from ci group by 1) v on v.day = d::date
    ),
    'by_hour', (
      select jsonb_agg(coalesce(v.n, 0) order by h)
      from generate_series(0, 23) as h
      left join (select extract(hour from local_at)::int as hour, count(*) as n from ci group by 1) v on v.hour = h
    )
  ) into result;
  return result;
end $$;
revoke execute on function public.gym_report(date, uuid) from public, anon;
grant execute on function public.gym_report(date, uuid) to authenticated;
