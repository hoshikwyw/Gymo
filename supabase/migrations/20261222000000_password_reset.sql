-- Front-desk password reset. Logins are phone + password with no SMS or email, so a member
-- who forgets their password asks the gym. The owner gets a one-time 8-digit code; the member
-- logs in with it and must choose a new password straight away.

alter table public.profiles add column must_change_password boolean not null default false;

-- The temporary password's hash, so the flag is cleared only once the password really changed.
create table private.password_resets (
  profile_id uuid primary key references public.profiles on delete cascade,
  temp_hash text not null,
  created_at timestamptz not null default now()
);
alter table private.password_resets enable row level security;
revoke all on private.password_resets from public, anon, authenticated;

-- Members and owners cannot set or clear the flag themselves; only the functions below do.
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
     or new.created_at <> old.created_at then
    raise exception 'errors.notAllowed';
  end if;
  if (new.plan_id is distinct from old.plan_id or new.plan_day <> old.plan_day)
     and not private.is_gym_owner(old.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  return new;
end $$;

-- The owner resets a member's password. Returns the one-time code to tell them.
-- Signs the member out everywhere, so a lost or shared phone loses access too.
create function public.reset_member_password(member_id uuid)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  p public.profiles;
  code text;
  hash text;
begin
  select * into p from public.profiles where id = member_id for update;
  if not found or not private.is_gym_owner(p.gym_id) or p.role <> 'member' then
    raise exception 'errors.notAllowed';
  end if;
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

-- Called after the signed-in person set a new password (supabase.auth.updateUser).
-- Clears the flag only if the password is no longer the temporary one.
create function public.password_changed()
returns public.profiles
language plpgsql volatile security definer set search_path = '' as $$
declare
  p public.profiles;
  r private.password_resets;
begin
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found then raise exception 'errors.notAllowed'; end if;
  select * into r from private.password_resets where profile_id = p.id;
  if found and exists (select 1 from auth.users u where u.id = auth.uid() and u.encrypted_password = r.temp_hash) then
    raise exception 'errors.samePassword';
  end if;
  delete from private.password_resets where profile_id = p.id;
  update public.profiles set must_change_password = false where id = p.id returning * into p;
  return p;
end $$;

revoke execute on function public.reset_member_password(uuid) from public, anon;
revoke execute on function public.password_changed() from public, anon;
grant execute on function public.reset_member_password(uuid) to authenticated;
grant execute on function public.password_changed() to authenticated;
