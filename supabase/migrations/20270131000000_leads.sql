-- Leads and enquiries: people who asked about the gym (walked in, called, wrote on Facebook or Viber,
-- came with a friend). The owner and front desk write them down with a day to follow up, mark them
-- contacted or not interested, and when someone with that phone becomes a member the lead is marked
-- joined by itself. Each morning the owner and desk are told how many follow-ups are due.

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  branch_id uuid references public.branches on delete set null,
  name text not null check (length(name) between 1 and 80),
  phone text not null default '' check (length(phone) <= 30),
  phone_key text generated always as (private.phone_key(phone)) stored,
  source text not null default 'walkin' check (source in ('walkin', 'phone', 'facebook', 'viber', 'friend', 'other')),
  note text not null default '' check (length(note) <= 200),
  follow_up date,
  status text not null default 'new' check (status in ('new', 'contacted', 'joined', 'lost')),
  -- The member they became.
  member_id uuid references public.profiles on delete set null,
  contacted_at timestamptz,
  -- When they joined or said no.
  closed_at timestamptz,
  created_by uuid references public.profiles on delete set null default private.my_profile_id(),
  created_at timestamptz not null default now()
);
create index leads_gym on public.leads (gym_id, created_at desc);
create index leads_phone on public.leads (gym_id, phone_key) where phone_key <> '';

alter table public.leads enable row level security;
create policy "lead: gym staff read" on public.leads for select to authenticated
  using (private.is_gym_staff(gym_id));
-- Written only by the functions below.
revoke insert, update, delete on public.leads from authenticated, anon;
create trigger leads_locked before insert or update or delete on public.leads
  for each row execute function private.block_locked_gym('gym_id');

/**
 * The owner or desk adds a lead (no id) or changes one. A new lead goes to the branch given, else the
 * desk person's own, else the gym's first. A phone that is already a member's is refused.
 */
create function public.save_lead(
  lead_id uuid, name text, phone text default '', source text default 'walkin', note text default '',
  follow_up date default null, at_branch uuid default null)
returns public.leads
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  me public.profiles;
  b uuid;
  l public.leads;
begin
  if g is null or not private.is_gym_staff(g) then raise exception 'errors.notAllowed'; end if;
  if save_lead.name is null or length(trim(save_lead.name)) not between 1 and 80
     or length(coalesce(save_lead.phone, '')) > 30 or length(coalesce(save_lead.note, '')) > 200
     or save_lead.source is null or save_lead.source not in ('walkin', 'phone', 'facebook', 'viber', 'friend', 'other')
     or (save_lead.follow_up is not null
         and (save_lead.follow_up < private.gym_today(g) - 365 or save_lead.follow_up > private.gym_today(g) + 365)) then
    raise exception 'errors.invalidInput';
  end if;
  if private.phone_key(save_lead.phone) <> '' and exists (
    select 1 from public.profiles where gym_id = g and phone_key = private.phone_key(save_lead.phone) and role = 'member') then
    raise exception 'errors.leadIsMember';
  end if;
  select * into me from public.profiles where auth_user_id = auth.uid();
  if save_lead.lead_id is null then
    b := coalesce(at_branch, case when me.role = 'staff' then me.branch_id end, private.first_branch(g));
  else
    select * into l from public.leads x where x.id = save_lead.lead_id and x.gym_id = g;
    if not found then raise exception 'errors.notAllowed'; end if;
    b := coalesce(at_branch, l.branch_id);
  end if;
  if b is not null and not exists (select 1 from public.branches where id = b and gym_id = g) then
    raise exception 'errors.notAllowed';
  end if;
  if save_lead.lead_id is null then
    insert into public.leads (gym_id, branch_id, name, phone, source, note, follow_up)
      values (g, b, trim(save_lead.name), trim(coalesce(save_lead.phone, '')), save_lead.source,
              trim(coalesce(save_lead.note, '')), save_lead.follow_up)
      returning * into l;
  else
    update public.leads x set name = trim(save_lead.name), phone = trim(coalesce(save_lead.phone, '')),
        source = save_lead.source, note = trim(coalesce(save_lead.note, '')), follow_up = save_lead.follow_up, branch_id = b
      where x.id = l.id returning * into l;
  end if;
  return l;
end $$;

/**
 * Contacted (with the next day to follow up, or none), not interested, or back to new. Joined is set
 * only when the person becomes a member.
 */
create function public.set_lead_status(lead_id uuid, status text, follow_up date default null)
returns public.leads
language plpgsql security definer set search_path = '' as $$
declare
  l public.leads;
begin
  select * into l from public.leads x where x.id = set_lead_status.lead_id for update;
  if not found or not private.is_gym_staff(l.gym_id) then raise exception 'errors.notAllowed'; end if;
  if set_lead_status.status is null or set_lead_status.status not in ('new', 'contacted', 'lost') or l.status = 'joined'
     or (set_lead_status.follow_up is not null and set_lead_status.follow_up > private.gym_today(l.gym_id) + 365) then
    raise exception 'errors.invalidInput';
  end if;
  update public.leads x set
      status = set_lead_status.status,
      follow_up = case when set_lead_status.status = 'lost' then null else set_lead_status.follow_up end,
      contacted_at = case when set_lead_status.status = 'contacted' then now() else x.contacted_at end,
      closed_at = case when set_lead_status.status = 'lost' then now() end
    where x.id = l.id returning * into l;
  return l;
end $$;

/** The owner or desk deletes a lead written by mistake. */
create function public.remove_lead(lead_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  l public.leads;
begin
  select * into l from public.leads x where x.id = remove_lead.lead_id;
  if not found or not private.is_gym_staff(l.gym_id) then raise exception 'errors.notAllowed'; end if;
  delete from public.leads where id = l.id;
  return l.id;
end $$;

/** A new member (added at the desk, from a join link or an import) whose phone matches a lead: it joined. */
create function private.lead_joined() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'member' and new.phone_key <> '' then
    update public.leads set status = 'joined', member_id = new.id, follow_up = null, closed_at = now()
      where gym_id = new.gym_id and phone_key = new.phone_key and status <> 'joined';
  end if;
  return new;
end $$;
create trigger profiles_lead_joined after insert on public.profiles
  for each row execute function private.lead_joined();

/**
 * Each morning: the owner and every desk person hear how many leads are due a follow-up (the desk only
 * those at their branch or with none).
 */
create function private.queue_lead_followups() returns void
language plpgsql security definer set search_path = '' as $$
declare
  p record;
begin
  for p in
    select s.id, s.role, (
      select count(*)::integer from public.leads l
      where l.gym_id = s.gym_id and l.status in ('new', 'contacted') and l.follow_up <= private.gym_today(s.gym_id)
        and (s.role = 'owner' or s.branch_id is null or l.branch_id is null or l.branch_id = s.branch_id)
    ) as due
    from public.profiles s
    where s.role in ('owner', 'staff') and s.auth_user_id is not null and private.gym_status(s.gym_id) <> 'locked'
  loop
    continue when p.due = 0;
    perform private.queue_push(array[p.id], 'leadsDue', jsonb_build_object('count', p.due, 'path', '/owner/dashboard/leads'));
  end loop;
end $$;

revoke execute on function private.lead_joined() from public, anon, authenticated;
revoke execute on function private.queue_lead_followups() from public, anon, authenticated;
revoke execute on function public.save_lead(uuid, text, text, text, text, date, uuid) from public, anon;
revoke execute on function public.set_lead_status(uuid, text, date) from public, anon;
revoke execute on function public.remove_lead(uuid) from public, anon;
grant execute on function public.save_lead(uuid, text, text, text, text, date, uuid) to authenticated;
grant execute on function public.set_lead_status(uuid, text, date) to authenticated;
grant execute on function public.remove_lead(uuid) to authenticated;

-- 9:00 in Myanmar.
select cron.schedule('gymo-lead-followups', '30 2 * * *', 'select private.queue_lead_followups()');
