-- QR check-in. Each gym has a secret check-in code, shown as a QR at the front desk.
-- A member checks in by scanning it (or typing it), so check-ins and the leaderboard
-- reflect real visits. The owner can change the code at any time if it leaks, and can
-- check a member in by hand.

create table public.gym_checkin_codes (
  gym_id uuid primary key references public.gyms on delete cascade,
  code text not null check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  updated_at timestamptz not null default now()
);

-- Members can read the gyms row, so the code lives here, readable by the owner only.
-- Written only by the functions below.
alter table public.gym_checkin_codes enable row level security;
create policy "check-in code: owner reads" on public.gym_checkin_codes for select to authenticated
  using (private.is_gym_owner(gym_id));

-- 8 characters without look-alikes (no 0/O, 1/I): 32^8 ≈ 10^12 codes, too many to guess.
create function private.new_checkin_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, 8)
$$;

-- Every gym gets a code when it is created.
create function private.gym_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.gym_checkin_codes (gym_id, code) values (new.id, private.new_checkin_code());
  return new;
end $$;

create trigger gym_created after insert on public.gyms
  for each row execute function private.gym_created();

insert into public.gym_checkin_codes (gym_id, code)
  select id, private.new_checkin_code() from public.gyms
  on conflict (gym_id) do nothing;

-- Shared by both ways of checking in: paid-up members only, once a day in the gym's time zone.
-- The caller must hold a lock on the profile row.
create function private.record_check_in(p public.profiles) returns public.check_ins
language plpgsql set search_path = '' as $$
declare
  tz text;
  ci public.check_ins;
begin
  if p.membership_end is null or p.membership_end < now() then raise exception 'errors.expired'; end if;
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

-- The signed-in member checks in with the code from the gym's QR.
drop function public.check_in();
create function public.check_in(code text)
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  -- Locking the profile row stops two quick scans from checking in twice.
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found or p.role <> 'member' then raise exception 'errors.notAllowed'; end if;
  if p.membership_end is null or p.membership_end < now() then raise exception 'errors.expired'; end if;
  if not exists (
    select 1 from public.gym_checkin_codes c
    where c.gym_id = p.gym_id and c.code = upper(regexp_replace(coalesce(check_in.code, ''), '[\s-]', '', 'g'))
  ) then
    raise exception 'errors.wrongCheckInCode';
  end if;
  return private.record_check_in(p);
end $$;

-- The owner checks a member in by hand (forgotten phone, broken camera).
create function public.owner_check_in(member_id uuid)
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = member_id for update;
  if not found or not private.is_gym_owner(p.gym_id) or p.role <> 'member' then
    raise exception 'errors.notAllowed';
  end if;
  return private.record_check_in(p);
end $$;

-- The owner replaces the code; the old QR stops working at once.
create function public.rotate_checkin_code()
returns text
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  new_code text;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  update public.gym_checkin_codes
     set code = private.new_checkin_code(), updated_at = now()
   where gym_id = g
  returning code into new_code;
  return new_code;
end $$;

revoke execute on function private.new_checkin_code() from public, anon, authenticated;
revoke execute on function private.gym_created() from public, anon, authenticated;
revoke execute on function private.record_check_in(public.profiles) from public, anon, authenticated;
revoke execute on function public.check_in(text) from public, anon;
revoke execute on function public.owner_check_in(uuid) from public, anon;
revoke execute on function public.rotate_checkin_code() from public, anon;
grant execute on function public.check_in(text) to authenticated;
grant execute on function public.owner_check_in(uuid) to authenticated;
grant execute on function public.rotate_checkin_code() to authenticated;
