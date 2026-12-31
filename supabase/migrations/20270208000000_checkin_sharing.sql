-- Stop QR sharing. Two ways one membership gets used by more people than paid for:
-- 1. A photo of the desk QR, sent to a friend or used to check in from home. A branch can now show
--    a changing QR on a phone or tablet at the desk: its code changes every 30 seconds and works for
--    up to a minute, so a photo soon stops working. The owner can turn the printed QR off.
-- 2. One account signed in on two people's phones. Each check-in now says which phone it came from
--    (a random id the app keeps). The first check-in from a phone the account has not used in the
--    last 30 days, while it did use another one, is marked and the desk is told, so they can look
--    at who is standing there. Shared accounts lists them; "It's fine" (a new phone, say) remembers
--    the phones it had.

-- ---------------------------------------------------------------- the changing QR
alter table public.gym_checkin_codes add column live_only boolean not null default false;

-- The secret the changing codes come from. Not in gym_checkin_codes, which staff read: nobody reads it.
create table private.checkin_live_secrets (
  branch_id uuid primary key references public.branches on delete cascade,
  secret text not null default gen_random_uuid()::text || gen_random_uuid()::text
);
insert into private.checkin_live_secrets (branch_id) select branch_id from public.gym_checkin_codes
  on conflict (branch_id) do nothing;

-- A new branch gets its own secret, and a new printed code a new secret, so changing the code stops
-- old changing codes too.
create function private.checkin_code_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.checkin_live_secrets (branch_id) values (new.branch_id)
  on conflict (branch_id) do update set secret = excluded.secret;
  return new;
end $$;
create trigger checkin_code_changed after insert or update of code on public.gym_checkin_codes
  for each row execute function private.checkin_code_changed();

-- Codes change every 30 seconds: this is the number of the 30 seconds we are in.
create function private.live_window() returns bigint
language sql stable set search_path = '' as $$
  select floor(extract(epoch from now()) / 30)::bigint
$$;

-- The changing code for one 30 seconds: 8 characters without look-alikes, like the printed code.
create function private.live_code(secret text, w bigint) returns text
language sql immutable set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(h, i) % 32, 1), '' order by i)
  from (select decode(md5(secret || ':' || w), 'hex') as h) x, generate_series(0, 7) as i
$$;

-- The branch a scanned or typed code is for. The changing code works in its 30 seconds and the next.
-- A changing code from the last 10 minutes, or the printed code when it is turned off, gets
-- errors.qrChanged ("scan the one on the desk screen"); anything else errors.wrongCheckInCode.
create function private.branch_for_code(g uuid, code text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  c text := upper(regexp_replace(coalesce(code, ''), '[\s-]', '', 'g'));
  w bigint := private.live_window();
  r record;
  old boolean := false;
begin
  for r in
    select k.branch_id, k.code, k.live_only, s.secret
    from public.gym_checkin_codes k join private.checkin_live_secrets s on s.branch_id = k.branch_id
    where k.gym_id = g
  loop
    if c = private.live_code(r.secret, w) or c = private.live_code(r.secret, w - 1) then return r.branch_id; end if;
    if c = r.code then
      if not r.live_only then return r.branch_id; end if;
      old := true;
    elsif exists (select 1 from generate_series(2, 20) d where private.live_code(r.secret, w - d) = c) then
      old := true;
    end if;
  end loop;
  if old then raise exception 'errors.qrChanged'; end if;
  raise exception 'errors.wrongCheckInCode';
end $$;

-- The desk screen shows this, and asks again when it runs out.
create function public.live_checkin_code(branch uuid default null)
returns table (code text, seconds_left integer, live_only boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  b uuid;
begin
  if g is null or not private.is_gym_staff(g) then raise exception 'errors.notAllowed'; end if;
  b := coalesce(live_checkin_code.branch, private.first_branch(g));
  return query
    select private.live_code(s.secret, private.live_window()),
           (30 - floor(extract(epoch from now()))::bigint % 30)::integer,
           k.live_only
    from public.gym_checkin_codes k join private.checkin_live_secrets s on s.branch_id = k.branch_id
    where k.gym_id = g and k.branch_id = b;
  if not found then raise exception 'errors.notFound'; end if;
end $$;

-- The owner turns the printed QR off (only the changing one works) or back on.
create function public.set_checkin_live_only(branch uuid, live_only boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  r boolean;
begin
  if g is null or not private.is_gym_owner(g) or set_checkin_live_only.live_only is null then
    raise exception 'errors.notAllowed';
  end if;
  update public.gym_checkin_codes k set live_only = set_checkin_live_only.live_only
   where k.gym_id = g and k.branch_id = coalesce(set_checkin_live_only.branch, private.first_branch(g))
  returning k.live_only into r;
  if r is null then raise exception 'errors.notFound'; end if;
  return r;
end $$;

-- ---------------------------------------------------------------- which phone
alter table public.check_ins add column device_id text check (length(device_id) between 8 and 64);
-- The first check-in from a phone the account had not used in 30 days, while it had used another.
alter table public.check_ins add column new_phone boolean not null default false;
create index check_ins_new_phone on public.check_ins (gym_id, at desc) where new_phone;

-- Phones the desk said are fine for this member (a new phone, a tablet at home).
create table public.known_phones (
  member_id uuid not null references public.profiles on delete cascade,
  gym_id uuid not null references public.gyms on delete cascade,
  device_id text not null,
  ok_by uuid references public.profiles on delete set null,
  ok_at timestamptz not null default now(),
  primary key (member_id, device_id)
);
create index known_phones_gym on public.known_phones (gym_id);
alter table public.known_phones enable row level security;
create policy "known phones: staff read" on public.known_phones for select to authenticated
  using ((select private.is_gym_staff(gym_id)));
revoke all on public.known_phones from anon, authenticated;
grant select on public.known_phones to authenticated;

-- The member checks in with a branch's code, from this phone: the visit counts at that branch.
drop function public.check_in(text);
create function public.check_in(code text, device text default null)
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  b uuid;
  refusal text;
  ci public.check_ins;
  d text := nullif(trim(coalesce(check_in.device, '')), '');
begin
  -- Locking the profile row stops two quick scans from checking in twice.
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found or p.role <> 'member' then raise exception 'errors.notAllowed'; end if;
  refusal := private.training_refusal(p);
  if refusal is not null then raise exception using message = refusal; end if;
  -- An odd id (an older or changed app) is left out rather than refused.
  if d is not null and length(d) not between 8 and 64 then d := null; end if;
  b := private.branch_for_code(p.gym_id, check_in.code);
  ci := private.record_check_in(p);
  update public.check_ins set branch_id = b, device_id = d,
    new_phone = d is not null
      and not exists (select 1 from public.known_phones k where k.member_id = p.id and k.device_id = d)
      and exists (select 1 from public.check_ins c where c.member_id = p.id and c.id <> ci.id
                  and c.at > now() - interval '30 days' and c.device_id is not null and c.device_id <> d)
      and not exists (select 1 from public.check_ins c where c.member_id = p.id and c.id <> ci.id
                      and c.at > now() - interval '30 days' and c.device_id = d)
  where id = ci.id returning * into ci;
  if ci.new_phone then
    perform private.queue_push(
      array(select x.id from public.profiles x where x.gym_id = p.gym_id
            and (x.role = 'owner' or (x.role = 'staff' and (x.branch_id is null or x.branch_id = b)))),
      'sharedPhone', jsonb_build_object('name', p.name, 'path', '/owner/dashboard/sharing'));
  end if;
  return ci;
end $$;
revoke execute on function public.check_in(text, text) from public, anon;
grant execute on function public.check_in(text, text) to authenticated;

-- Members whose account checked in from 2 or more phones in the last 30 days, one of them not yet
-- said to be fine, newest other phone first.
create function public.shared_accounts()
returns table (member_id uuid, phones integer, last_new timestamptz, last_branch uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
begin
  if g is null or not private.is_gym_staff(g) then raise exception 'errors.notAllowed'; end if;
  return query
    select c.member_id, count(distinct c.device_id)::integer,
           max(c.at) filter (where c.new_phone),
           (array_agg(c.branch_id order by c.at desc) filter (where c.new_phone))[1]
    from public.check_ins c
    where c.gym_id = g and c.member_id is not null and c.device_id is not null and c.at > now() - interval '30 days'
    group by c.member_id
    having count(distinct c.device_id) >= 2
       and bool_or(not exists (select 1 from public.known_phones k where k.member_id = c.member_id and k.device_id = c.device_id))
    order by 3 desc nulls last;
end $$;

-- The desk asked and it is fine: the phones this member used in the last 30 days are remembered.
create function public.phones_are_fine(member_id uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(phones_are_fine.member_id);
  n integer;
begin
  insert into public.known_phones (member_id, gym_id, device_id, ok_by)
    select distinct p.id, p.gym_id, c.device_id, private.my_profile_id()
    from public.check_ins c
    where c.member_id = p.id and c.device_id is not null and c.at > now() - interval '30 days'
  on conflict on constraint known_phones_pkey do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- staff clock in with either QR
create or replace function public.clock_in(code text)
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
  b := private.branch_for_code(p.gym_id, clock_in.code);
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

-- ---------------------------------------------------------------- grants
revoke execute on function private.checkin_code_changed() from public, anon, authenticated;
revoke execute on function private.live_window() from public, anon, authenticated;
revoke execute on function private.live_code(text, bigint) from public, anon, authenticated;
revoke execute on function private.branch_for_code(uuid, text) from public, anon, authenticated;
revoke execute on function public.live_checkin_code(uuid) from public, anon;
revoke execute on function public.set_checkin_live_only(uuid, boolean) from public, anon;
revoke execute on function public.shared_accounts() from public, anon;
revoke execute on function public.phones_are_fine(uuid) from public, anon;
grant execute on function public.live_checkin_code(uuid) to authenticated;
grant execute on function public.set_checkin_live_only(uuid, boolean) to authenticated;
grant execute on function public.shared_accounts() to authenticated;
grant execute on function public.phones_are_fine(uuid) to authenticated;
