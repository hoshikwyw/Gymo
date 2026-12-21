-- 1. A membership lasts through its last day. Check-in and pausing used to stop at the hour the
--    membership was bought, while the app still said "Ends today". They now use the same rule as
--    workouts: private.training_refusal(), which compares dates in the gym's calendar.
-- 2. The owner can bring an existing member list into Gymo in one go.

-- ---------------------------------------------------------------- the last day
create or replace function private.record_check_in(p public.profiles) returns public.check_ins
language plpgsql set search_path = '' as $$
declare
  refusal text := private.training_refusal(p);
  tz text;
  ci public.check_ins;
begin
  if refusal is not null then raise exception using message = refusal; end if;
  select timezone into tz from public.gyms where id = p.gym_id;
  if exists (
    select 1 from public.check_ins c
    where c.member_id = p.id and (c.at at time zone tz)::date = (now() at time zone tz)::date
  ) then
    raise exception 'errors.alreadyCheckedIn';
  end if;
  insert into public.check_ins (gym_id, member_id) values (p.gym_id, p.id) returning * into ci;
  return ci;
end $$;

create or replace function public.check_in(code text)
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  refusal text;
begin
  -- Locking the profile row stops two quick scans from checking in twice.
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found or p.role <> 'member' then raise exception 'errors.notAllowed'; end if;
  refusal := private.training_refusal(p);
  if refusal is not null then raise exception using message = refusal; end if;
  if not exists (
    select 1 from public.gym_checkin_codes c
    where c.gym_id = p.gym_id and c.code = upper(regexp_replace(coalesce(check_in.code, ''), '[\s-]', '', 'g'))
  ) then
    raise exception 'errors.wrongCheckInCode';
  end if;
  return private.record_check_in(p);
end $$;

create or replace function public.pause_membership(member_id uuid, days integer, reason text default '')
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(pause_membership.member_id);
  refusal text := private.training_refusal(p);
  today date;
begin
  if days is null or days < 1 or days > 90 or length(coalesce(reason, '')) > 100 then
    raise exception 'errors.invalidInput';
  end if;
  if refusal = 'errors.paused' then raise exception 'errors.alreadyPaused'; end if;
  if refusal is not null then raise exception using message = refusal; end if;
  today := private.gym_today(p.gym_id);
  insert into public.membership_pauses (gym_id, member_id, starts, ends, days, reason)
    values (p.gym_id, p.id, today, today + days - 1, days, trim(coalesce(reason, '')));
  update public.profiles
    set paused_until = today + days - 1, membership_end = membership_end + make_interval(days => days)
    where id = p.id returning * into p;
  return p;
end $$;

-- ---------------------------------------------------------------- member import
-- Adds members from the owner's old list: [{"name", "phone", "ends", "joined"}], dates as
-- yyyy-mm-dd or null. All or nothing, except that phone numbers already in the gym are left as
-- they are. No payments are recorded, so income reports stay true. Returns how many were added.
create function public.import_members(members jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  tz text;
  added integer;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  if members is null or jsonb_typeof(members) <> 'array' or jsonb_array_length(members) not between 1 and 2000 then
    raise exception 'errors.invalidInput';
  end if;
  select timezone into tz from public.gyms where id = g;

  if exists (
    select 1 from jsonb_to_recordset(members) as m(name text, phone text, ends text, joined text)
    where length(trim(coalesce(m.name, ''))) not between 1 and 80
       or private.phone_key(coalesce(m.phone, '')) !~ '^959\d{7,9}$'
       or m.ends !~ '^20\d\d-\d\d-\d\d$'
       or m.joined !~ '^(19|20)\d\d-\d\d-\d\d$'
  ) then
    raise exception 'errors.invalidInput';
  end if;

  -- Noon, so no time zone can move a date to the day before or after.
  insert into public.profiles (gym_id, role, name, phone, membership_end, created_at)
  select g, 'member', trim(m.name), trim(m.phone),
         (m.ends::date + time '12:00') at time zone tz,
         least(coalesce((m.joined::date + time '12:00') at time zone tz, now()), now())
    from jsonb_to_recordset(members) as m(name text, phone text, ends text, joined text)
  on conflict (gym_id, phone_key) where phone_key <> '' do nothing;
  get diagnostics added = row_count;
  return added;
exception
  -- A date that does not exist, such as 2026-02-31.
  when datetime_field_overflow or invalid_datetime_format then raise exception 'errors.invalidInput';
end $$;

revoke execute on function public.import_members(jsonb) from public, anon;
grant execute on function public.import_members(jsonb) to authenticated;

-- Adding a member by hand starts unpaid. An end date comes only from a payment or the owner's
-- import, so staff cannot hand out free memberships by calling the server directly.
drop policy "profile: staff add members" on public.profiles;
create policy "profile: staff add members" on public.profiles for insert to authenticated
  with check ((select private.is_gym_staff(gym_id)) and role = 'member' and auth_user_id is null
              and membership_end is null and paused_until is null);
