-- Membership pause (freeze): the owner holds a member's days while they travel, are sick or go
-- home for Thingyan. Pausing adds the days to the end date; resuming early takes the unused days
-- back. While paused the member cannot check in.

-- Last paused day (in the gym's calendar), or null. Set only by the functions below.
alter table public.profiles add column paused_until date;

-- History of pauses, for the owner and the member.
create table public.membership_pauses (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  starts date not null,
  ends date not null,
  days integer not null check (days between 1 and 90),
  reason text not null default '' check (length(reason) <= 100),
  -- The day the owner resumed it early; ends stays as planned.
  resumed_on date,
  created_at timestamptz not null default now(),
  check (ends = starts + days - 1)
);
create index membership_pauses_member on public.membership_pauses (member_id, starts desc);

alter table public.membership_pauses enable row level security;
create policy "pause: read own or as owner" on public.membership_pauses for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_owner(gym_id)));
-- Written only by pause_membership() and resume_membership().
revoke insert, update, delete on public.membership_pauses from authenticated, anon;

-- Members and owners cannot set paused_until by hand either.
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
  if (new.plan_id is distinct from old.plan_id or new.plan_day <> old.plan_day)
     and not private.is_gym_owner(old.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  return new;
end $$;

-- Today in the gym's time zone.
create function private.gym_today(g uuid) returns date
language sql stable set search_path = '' as $$
  select (now() at time zone timezone)::date from public.gyms where id = g
$$;

-- The owner pauses a paid-up member's membership from today for `days` days.
create function public.pause_membership(member_id uuid, days integer, reason text default '')
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  today date;
begin
  select * into p from public.profiles where id = pause_membership.member_id for update;
  if not found or p.role <> 'member' or not private.is_gym_owner(p.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  if days is null or days < 1 or days > 90 or length(coalesce(reason, '')) > 100 then
    raise exception 'errors.invalidInput';
  end if;
  if p.membership_end is null or p.membership_end < now() then raise exception 'errors.expired'; end if;
  today := private.gym_today(p.gym_id);
  if p.paused_until >= today then raise exception 'errors.alreadyPaused'; end if;

  insert into public.membership_pauses (gym_id, member_id, starts, ends, days, reason)
    values (p.gym_id, p.id, today, today + days - 1, days, trim(coalesce(reason, '')));
  update public.profiles
    set paused_until = today + days - 1, membership_end = membership_end + make_interval(days => days)
    where id = p.id returning * into p;
  return p;
end $$;

-- The owner ends a pause early. Today and the rest of the pause were not used, so they come
-- off the end date again (resuming on the day it started gives every day back).
create function public.resume_membership(member_id uuid)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  today date;
  unused integer;
begin
  select * into p from public.profiles where id = resume_membership.member_id for update;
  if not found or p.role <> 'member' or not private.is_gym_owner(p.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  today := private.gym_today(p.gym_id);
  if p.paused_until is null or p.paused_until < today then raise exception 'errors.notPaused'; end if;

  unused := p.paused_until - today + 1;
  update public.membership_pauses set resumed_on = today
    where membership_pauses.member_id = p.id and resumed_on is null and today between starts and ends;
  update public.profiles
    set paused_until = null, membership_end = membership_end - make_interval(days => unused)
    where id = p.id returning * into p;
  return p;
end $$;

-- Check-in refuses paused members (QR and owner check-in both go through here).
create or replace function private.record_check_in(p public.profiles) returns public.check_ins
language plpgsql set search_path = '' as $$
declare
  tz text;
  ci public.check_ins;
begin
  if p.membership_end is null or p.membership_end < now() then raise exception 'errors.expired'; end if;
  select timezone into tz from public.gyms where id = p.gym_id;
  if p.paused_until >= (now() at time zone tz)::date then raise exception 'errors.paused'; end if;
  if exists (
    select 1 from public.check_ins c
    where c.member_id = p.id and (c.at at time zone tz)::date = (now() at time zone tz)::date
  ) then
    raise exception 'errors.alreadyCheckedIn';
  end if;
  insert into public.check_ins (gym_id, member_id) values (p.gym_id, p.id) returning * into ci;
  return ci;
end $$;

revoke execute on function private.record_check_in(public.profiles) from public, anon, authenticated;
revoke execute on function private.gym_today(uuid) from public, anon;
revoke execute on function public.pause_membership(uuid, integer, text) from public, anon;
revoke execute on function public.resume_membership(uuid) from public, anon;
grant execute on function public.pause_membership(uuid, integer, text) to authenticated;
grant execute on function public.resume_membership(uuid) to authenticated;
