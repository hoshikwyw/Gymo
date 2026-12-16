-- Front-desk staff: the owner adds them by name and phone; they join with the gym code like
-- members. Staff run the front desk (members, payments, check-in, pauses, password resets,
-- plans) but not the business: reports, export, gym settings and prices, the timetable,
-- exercises and plans, announcements, removing members and managing staff stay with the owner.

-- Owner or staff of gym g.
create function private.is_gym_staff(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where auth_user_id = (select auth.uid()) and gym_id = g and role in ('owner', 'staff')
  )
$$;

-- Loads and locks a member for a front-desk action, or refuses.
create function private.front_desk_member(member_id uuid) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = front_desk_member.member_id for update;
  if not found or p.role <> 'member' or not private.is_gym_staff(p.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  return p;
end $$;

-- ---------------------------------------------------------------- policies
drop policy "profile: read self or as owner" on public.profiles;
create policy "profile: read self or as staff" on public.profiles for select to authenticated
  using (auth_user_id = (select auth.uid()) or (select private.is_gym_staff(gym_id)));

drop policy "profile: owner adds members" on public.profiles;
create policy "profile: staff add members" on public.profiles for insert to authenticated
  with check ((select private.is_gym_staff(gym_id)) and role = 'member' and auth_user_id is null);

-- The owner edits anyone in the gym; staff edit members only (not the owner or other staff).
drop policy "profile: edit self or as owner" on public.profiles;
create policy "profile: edit self, as owner, or members as staff" on public.profiles for update to authenticated
  using (auth_user_id = (select auth.uid()) or (select private.is_gym_owner(gym_id))
         or ((select private.is_gym_staff(gym_id)) and role = 'member'))
  with check (auth_user_id = (select auth.uid()) or (select private.is_gym_owner(gym_id))
         or ((select private.is_gym_staff(gym_id)) and role = 'member'));

drop policy "payment: read own or as owner" on public.payments;
create policy "payment: read own or as staff" on public.payments for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_staff(gym_id)));

drop policy "workout log: read own or as owner" on public.workout_logs;
create policy "workout log: read own or as staff" on public.workout_logs for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_staff(gym_id)));

drop policy "check-in: read own or as owner" on public.check_ins;
create policy "check-in: read own or as staff" on public.check_ins for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_staff(gym_id)));

drop policy "pause: read own or as owner" on public.membership_pauses;
create policy "pause: read own or as staff" on public.membership_pauses for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_staff(gym_id)));

-- Staff show the QR poster at the desk; only the owner can change the code.
drop policy "check-in code: owner reads" on public.gym_checkin_codes;
create policy "check-in code: staff read" on public.gym_checkin_codes for select to authenticated
  using (private.is_gym_staff(gym_id));

-- Staff may assign plans too.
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
     and not private.is_gym_staff(old.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- front-desk functions
create or replace function public.renew_membership(member_id uuid, months integer, amount integer, method public.payment_method)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(renew_membership.member_id);
begin
  if renew_membership.months is null or renew_membership.months not between 1 and 36
     or renew_membership.amount is null or renew_membership.amount < 0 then
    raise exception 'errors.invalidInput';
  end if;
  update public.profiles
     set membership_end = greatest(coalesce(p.membership_end, now()), now())
                          + make_interval(months => renew_membership.months)
   where id = p.id
  returning * into p;
  insert into public.payments (gym_id, member_id, amount, method, months)
    values (p.gym_id, p.id, renew_membership.amount, renew_membership.method, renew_membership.months);
  return p;
end $$;

create or replace function public.owner_check_in(member_id uuid)
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
begin
  return private.record_check_in(private.front_desk_member(owner_check_in.member_id));
end $$;

create or replace function public.reset_member_password(member_id uuid)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(reset_member_password.member_id);
  code text;
  hash text;
begin
  if p.auth_user_id is null then raise exception 'errors.noAppAccount'; end if;
  code := lpad((floor(random() * 100000000))::bigint::text, 8, '0');
  hash := extensions.crypt(code, extensions.gen_salt('bf', 10));
  update auth.users set encrypted_password = hash, updated_at = now() where id = p.auth_user_id;
  delete from auth.sessions where user_id = p.auth_user_id;
  insert into private.password_resets (profile_id, temp_hash) values (p.id, hash)
    on conflict (profile_id) do update set temp_hash = excluded.temp_hash, created_at = now();
  update public.profiles set must_change_password = true where id = p.id;
  return code;
end $$;

create or replace function public.pause_membership(member_id uuid, days integer, reason text default '')
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(pause_membership.member_id);
  today date;
begin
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

create or replace function public.resume_membership(member_id uuid)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(resume_membership.member_id);
  today date := private.gym_today(p.gym_id);
  unused integer;
begin
  if p.paused_until is null or p.paused_until < today then raise exception 'errors.notPaused'; end if;
  unused := p.paused_until - today + 1;
  update public.membership_pauses set resumed_on = today
    where membership_pauses.member_id = p.id and resumed_on is null and today between starts and ends;
  update public.profiles
    set paused_until = null, membership_end = membership_end - make_interval(days => unused)
    where id = p.id returning * into p;
  return p;
end $$;

-- ---------------------------------------------------------------- staff accounts
-- The owner adds a staff member; they join from the app with the gym code and this phone.
create function public.add_staff(staff_name text, staff_phone text)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  p public.profiles;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  if coalesce(trim(staff_name), '') = '' or private.phone_key(staff_phone) = '' then raise exception 'errors.required'; end if;
  if exists (select 1 from public.profiles where gym_id = g and phone_key = private.phone_key(staff_phone)) then
    raise exception 'errors.phoneTaken';
  end if;
  insert into public.profiles (gym_id, role, name, phone)
    values (g, 'staff', trim(staff_name), trim(staff_phone)) returning * into p;
  return p;
end $$;

-- The owner removes a staff member; their app account loses access to the gym at once.
create function public.remove_staff(staff_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.profiles
   where id = staff_id and role = 'staff' and private.is_gym_owner(gym_id);
  if not found then raise exception 'errors.notAllowed'; end if;
  return staff_id;
end $$;

-- Joining links a profile the owner added, member or staff, by phone.
create or replace function public.join_gym(code text, member_name text, member_phone text)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g public.gyms;
  p public.profiles;
  key text := private.phone_key(member_phone);
begin
  if uid is null then raise exception 'errors.notAllowed'; end if;
  if exists (select 1 from public.profiles where auth_user_id = uid) then
    raise exception 'errors.alreadyInGym';
  end if;
  if coalesce(trim(member_name), '') = '' or key = '' then
    raise exception 'errors.required';
  end if;
  select * into g from public.gyms where join_code = upper(trim(code));
  if not found then raise exception 'errors.invalidCode'; end if;

  update public.profiles
     set auth_user_id = uid
   where gym_id = g.id and phone_key = key and role in ('member', 'staff') and auth_user_id is null
  returning * into p;
  if found then return p; end if;

  if exists (select 1 from public.profiles where gym_id = g.id and phone_key = key) then
    raise exception 'errors.phoneTaken';
  end if;
  insert into public.profiles (gym_id, auth_user_id, role, name, phone)
    values (g.id, uid, 'member', trim(member_name), trim(member_phone))
    returning * into p;
  return p;
end $$;

revoke execute on function private.is_gym_staff(uuid) from public, anon;
revoke execute on function private.front_desk_member(uuid) from public, anon, authenticated;
revoke execute on function public.add_staff(text, text) from public, anon;
revoke execute on function public.remove_staff(uuid) from public, anon;
grant execute on function private.is_gym_staff(uuid) to authenticated;
grant execute on function public.add_staff(text, text) to authenticated;
grant execute on function public.remove_staff(uuid) to authenticated;
