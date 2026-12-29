-- Equipment and repairs. The owner lists the gym's machines by area and branch, with a service every so
-- many months if it needs one. The front desk marks a machine out of order with a note, and members see
-- what is out of order (so they don't come for a broken machine). A repair or service is logged when it is
-- done: a repair puts the machine back in order, a service sets its last service day. Only the owner
-- enters what it cost, which is saved as a repairs expense (like all business numbers, the owner's only).

create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  branch_id uuid not null references public.branches on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  area text not null default '' check (length(area) <= 40),
  -- Serviced every this many months; null: no service schedule.
  service_months integer check (service_months between 1 and 24),
  last_service date,
  -- Out of order since, why and who said so; null when it works.
  broken_at timestamptz,
  broken_note text check (length(broken_note) <= 200),
  broken_by uuid references public.profiles on delete set null,
  fixed_at timestamptz,
  -- Taken off: a machine with repairs is kept for its history instead of deleted.
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index equipment_gym on public.equipment (gym_id, branch_id);
create index equipment_broken_by on public.equipment (broken_by);

create table public.equipment_repairs (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  equipment_id uuid not null references public.equipment on delete cascade,
  kind text not null check (kind in ('repair', 'service')),
  cost integer not null default 0 check (cost between 0 and 100000000),
  note text not null default '' check (length(note) <= 200),
  -- What was wrong, when it was a repair of a machine out of order.
  problem text check (length(problem) <= 200),
  day date not null,
  expense_id uuid references public.expenses on delete set null,
  done_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index equipment_repairs_equipment on public.equipment_repairs (equipment_id, day desc);
create index equipment_repairs_gym on public.equipment_repairs (gym_id, day);
create index equipment_repairs_expense on public.equipment_repairs (expense_id);
create index equipment_repairs_done_by on public.equipment_repairs (done_by);

alter table public.equipment enable row level security;
alter table public.equipment_repairs enable row level security;
-- Everyone in the gym sees the machines and which are out of order; repairs and their costs: the owner.
create policy "equipment: gym reads" on public.equipment for select to authenticated using (gym_id = (select private.my_gym_id()));
create policy "equipment repair: owner reads" on public.equipment_repairs for select to authenticated
  using ((select private.is_gym_owner(gym_id)));
revoke all on public.equipment, public.equipment_repairs from anon, authenticated;
grant select on public.equipment, public.equipment_repairs to authenticated;
create trigger equipment_locked before insert or update or delete on public.equipment
  for each row execute function private.block_locked_gym('gym_id');
create trigger equipment_repairs_locked before insert or update or delete on public.equipment_repairs
  for each row execute function private.block_locked_gym('gym_id');

/** The owner adds a machine (equipment_id null) or changes one: name, area, service schedule, branch. */
create function public.save_equipment(
  equipment_id uuid, name text, area text default '', service_months integer default null, at_branch uuid default null)
returns public.equipment
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  b uuid;
  e public.equipment;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  if save_equipment.name is null or length(trim(save_equipment.name)) not between 1 and 60
     or length(coalesce(save_equipment.area, '')) > 40
     or (save_equipment.service_months is not null and save_equipment.service_months not between 1 and 24) then
    raise exception 'errors.invalidInput';
  end if;
  if save_equipment.equipment_id is null then
    b := coalesce(at_branch, private.first_branch(g));
  else
    select * into e from public.equipment x where x.id = save_equipment.equipment_id and x.gym_id = g;
    if not found then raise exception 'errors.notAllowed'; end if;
    b := coalesce(at_branch, e.branch_id);
  end if;
  if not exists (select 1 from public.branches where id = b and gym_id = g) then raise exception 'errors.notAllowed'; end if;
  if save_equipment.equipment_id is null then
    insert into public.equipment (gym_id, branch_id, name, area, service_months, last_service)
      values (g, b, trim(save_equipment.name), trim(coalesce(save_equipment.area, '')), save_equipment.service_months,
              case when save_equipment.service_months is not null then private.gym_today(g) end)
      returning * into e;
  else
    update public.equipment x set name = trim(save_equipment.name), area = trim(coalesce(save_equipment.area, '')),
        service_months = save_equipment.service_months, branch_id = b,
        last_service = case when save_equipment.service_months is null then x.last_service else coalesce(x.last_service, private.gym_today(g)) end
      where x.id = e.id returning * into e;
  end if;
  return e;
end $$;

/** The owner takes a machine away: deleted if it has no repairs, else kept but taken off. */
create function public.remove_equipment(equipment_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  e public.equipment;
begin
  select * into e from public.equipment x where x.id = remove_equipment.equipment_id;
  if not found or not private.is_gym_owner(e.gym_id) then raise exception 'errors.notAllowed'; end if;
  if exists (select 1 from public.equipment_repairs r where r.equipment_id = e.id) then
    update public.equipment set active = false, broken_at = null, broken_note = null where id = e.id;
  else
    delete from public.equipment where id = e.id;
  end if;
  return e.id;
end $$;

/** The front desk marks a machine out of order, with what is wrong (or changes the note). */
create function public.report_broken(equipment_id uuid, note text default '')
returns public.equipment
language plpgsql security definer set search_path = '' as $$
declare
  e public.equipment;
begin
  select * into e from public.equipment x where x.id = report_broken.equipment_id;
  if not found or not private.is_gym_staff(e.gym_id) or not e.active then raise exception 'errors.notAllowed'; end if;
  if length(coalesce(report_broken.note, '')) > 200 then raise exception 'errors.invalidInput'; end if;
  update public.equipment x set broken_at = coalesce(x.broken_at, now()), broken_note = nullif(trim(coalesce(report_broken.note, '')), ''),
      broken_by = case when x.broken_at is null then private.my_profile_id() else x.broken_by end
    where x.id = e.id returning * into e;
  return e;
end $$;

/**
 * A repair (puts the machine back in order) or a service (sets its last service day) is done. The front
 * desk logs it without a cost; the owner may add what it cost, saved as a repairs expense that day.
 */
create function public.log_repair(equipment_id uuid, kind text, cost integer default 0, note text default '')
returns public.equipment
language plpgsql security definer set search_path = '' as $$
declare
  e public.equipment;
  today date;
  ex uuid;
begin
  select * into e from public.equipment x where x.id = log_repair.equipment_id for update;
  if not found or not private.is_gym_staff(e.gym_id) or not e.active then raise exception 'errors.notAllowed'; end if;
  if log_repair.kind is null or log_repair.kind not in ('repair', 'service') or log_repair.cost is null
     or log_repair.cost not between 0 and 100000000 or length(coalesce(log_repair.note, '')) > 200 then
    raise exception 'errors.invalidInput';
  end if;
  if log_repair.cost > 0 and not private.is_gym_owner(e.gym_id) then raise exception 'errors.notAllowed'; end if;
  if log_repair.kind = 'repair' and e.broken_at is null then raise exception 'errors.notBroken'; end if;
  today := private.gym_today(e.gym_id);
  if log_repair.cost > 0 then
    insert into public.expenses (gym_id, branch_id, category, amount, spent_on, note, created_by)
      values (e.gym_id, e.branch_id, 'repairs', log_repair.cost, today,
              left(e.name || case when trim(coalesce(log_repair.note, '')) <> '' then ': ' || trim(log_repair.note) else '' end, 200),
              private.my_profile_id())
      returning id into ex;
  end if;
  insert into public.equipment_repairs (gym_id, equipment_id, kind, cost, note, problem, day, expense_id, done_by)
    values (e.gym_id, e.id, log_repair.kind, log_repair.cost, trim(coalesce(log_repair.note, '')),
            case when log_repair.kind = 'repair' then e.broken_note end, today, ex, private.my_profile_id());
  if log_repair.kind = 'repair' then
    update public.equipment set broken_at = null, broken_note = null, broken_by = null, fixed_at = now() where id = e.id returning * into e;
  else
    update public.equipment set last_service = today where id = e.id returning * into e;
  end if;
  return e;
end $$;

revoke execute on function public.save_equipment(uuid, text, text, integer, uuid) from public, anon;
revoke execute on function public.remove_equipment(uuid) from public, anon;
revoke execute on function public.report_broken(uuid, text) from public, anon;
revoke execute on function public.log_repair(uuid, text, integer, text) from public, anon;
grant execute on function public.save_equipment(uuid, text, text, integer, uuid) to authenticated;
grant execute on function public.remove_equipment(uuid) to authenticated;
grant execute on function public.report_broken(uuid, text) to authenticated;
grant execute on function public.log_repair(uuid, text, integer, text) to authenticated;
