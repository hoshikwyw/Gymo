-- Account recovery and deletion.
--   * Gymo's support phone, shown to owners who forgot their password and on the legal pages.
--   * One-time password codes for front-desk staff (from the owner) and owners (from Gymo).
--   * Deleting your own account (members and staff) or your whole gym (owners), as Google Play
--     and the App Store require. Photos are removed by the app first through Storage, which
--     cannot be cleaned from SQL.

-- ---------------------------------------------------------------- Gymo support phone
create table public.gymo_support (
  only_row boolean primary key default true check (only_row),
  phone text not null check (length(trim(phone)) between 6 and 30)
);
alter table public.gymo_support enable row level security;
create policy "support: everyone reads" on public.gymo_support for select to anon, authenticated using (true);
grant select on public.gymo_support to anon, authenticated;

create function public.admin_set_support_phone(phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_gymo_admin();
  if coalesce(trim(phone), '') = '' then
    delete from public.gymo_support;
    return;
  end if;
  if length(trim(phone)) not between 6 and 30 then raise exception 'errors.invalidInput'; end if;
  insert into public.gymo_support (only_row, phone) values (true, trim(phone))
    on conflict (only_row) do update set phone = excluded.phone;
end $$;

-- ---------------------------------------------------------------- one-time password codes
-- Gives the login of this profile a one-time 8-digit code and signs it out everywhere. The next
-- login must choose a new password (see 20261222000000_password_reset.sql).
create function private.issue_reset_code(profile_id uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  p public.profiles;
  code text := lpad((floor(random() * 100000000))::bigint::text, 8, '0');
  hash text := extensions.crypt(code, extensions.gen_salt('bf', 10));
begin
  select * into p from public.profiles where id = profile_id for update;
  if not found then raise exception 'errors.notFound'; end if;
  if p.auth_user_id is null then raise exception 'errors.noAppAccount'; end if;
  update auth.users set encrypted_password = hash, updated_at = now() where id = p.auth_user_id;
  delete from auth.sessions where user_id = p.auth_user_id;
  insert into private.password_resets (profile_id, temp_hash) values (p.id, hash)
    on conflict on constraint password_resets_pkey do update set temp_hash = excluded.temp_hash, created_at = now();
  update public.profiles set must_change_password = true where id = p.id;
  return code;
end $$;
revoke execute on function private.issue_reset_code(uuid) from public, anon, authenticated;

-- The owner resets a front-desk staff member's password.
create function public.reset_staff_password(staff_id uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = staff_id and role = 'staff' and private.is_gym_owner(gym_id)) then
    raise exception 'errors.notAllowed';
  end if;
  return private.issue_reset_code(staff_id);
end $$;

-- Gymo resets an owner's password, after calling the owner's number on file.
create function public.admin_reset_owner_password(gym uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  owner_id uuid;
begin
  perform private.require_gymo_admin();
  select id into owner_id from public.profiles where gym_id = gym and role = 'owner' order by created_at limit 1;
  if owner_id is null then raise exception 'errors.notFound'; end if;
  return private.issue_reset_code(owner_id);
end $$;

-- ---------------------------------------------------------------- deleting accounts
-- Deleting is a right even in a read-only gym: what delete_my_account() and delete_my_gym() change
-- (the rows they delete, and what the database clears with them) skips the lock. Only those two
-- functions set gymo.deleting_account, for their own transaction.
create or replace function private.block_locked_gym() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  g uuid;
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if current_setting('gymo.admin', true) = 'on' and private.is_gymo_admin() then return coalesce(new, old); end if;
  if current_setting('gymo.deleting_account', true) = 'on' then return coalesce(new, old); end if;
  if tg_table_name = 'profiles' and tg_op = 'UPDATE' then
    if old.auth_user_id = auth.uid() then return new; end if;
  end if;
  g := case tg_argv[0]
    when 'post_id' then (select gym_id from public.posts where id = (rec ->> 'post_id')::uuid)
    else (rec ->> tg_argv[0])::uuid
  end;
  if g is not null and private.gym_status(g) = 'locked' then
    raise exception 'errors.gymLocked';
  end if;
  return coalesce(new, old);
end $$;

-- Deleting a whole gym deletes its exercises together with the plans that use them.
create or replace function private.block_used_exercise() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('gymo.deleting_account', true) = 'on' then return old; end if;
  if exists (
    select 1
    from public.plans p,
         jsonb_array_elements(p.days) d,
         jsonb_array_elements(coalesce(d -> 'items', '[]')) i
    where p.gym_id = old.gym_id and i ->> 'exerciseId' = old.id::text
  ) then
    raise exception 'errors.exerciseInUse';
  end if;
  return old;
end $$;

-- Payments to Gymo are Gymo's own records: they stay, with the gym's name, when a gym is deleted.
alter table public.subscription_payments add column gym_name text;
update public.subscription_payments s set gym_name = g.name from public.gyms g where g.id = s.gym_id;
alter table public.subscription_payments alter column gym_id drop not null,
  drop constraint subscription_payments_gym_id_fkey,
  add constraint subscription_payments_gym_id_fkey foreign key (gym_id) references public.gyms on delete set null;

create function private.keep_gym_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.gym_name := coalesce((select name from public.gyms where id = new.gym_id), new.gym_name);
  return new;
end $$;
create trigger subscription_payments_gym_name before insert on public.subscription_payments
  for each row execute function private.keep_gym_name();

-- The admin lists keep showing payments of deleted gyms.
create or replace function public.admin_subscription_payments()
returns table (
  id uuid, gym_id uuid, gym_name text, owner_name text, owner_phone text, plan text, months integer, amount integer,
  method public.payment_method, transaction_no text, proof_path text, status text, note text,
  created_at timestamptz, decided_at timestamptz, same_number boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_gymo_admin() then raise exception 'errors.notAllowed'; end if;
  return query
  select s.id, s.gym_id, coalesce(g.name, s.gym_name, ''), o.name, o.phone, s.plan, s.months, s.amount, s.method,
         s.transaction_no, s.proof_path, s.status, s.note, s.created_at, s.decided_at,
         s.transaction_no is not null and exists (
           select 1 from public.subscription_payments x
            where x.id <> s.id and x.transaction_no = s.transaction_no and x.status in ('pending', 'approved'))
    from (
      (select a.* from public.subscription_payments a where a.status = 'pending')
      union all
      (select d.* from public.subscription_payments d where d.status <> 'pending' order by d.created_at desc limit 300)
    ) s
    left join public.gyms g on g.id = s.gym_id
    left join lateral (
      select p.name, p.phone from public.profiles p where p.gym_id = s.gym_id and p.role = 'owner' order by p.created_at limit 1
    ) o on true
   order by s.status <> 'pending', s.created_at desc;
end $$;

-- A member or front-desk staff member deletes their own account. Their login and what they
-- wrote or tracked themselves go; the gym keeps its own records (membership, payments, visits).
create function public.delete_my_account() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
begin
  select * into p from public.profiles where auth_user_id = uid for update;
  if uid is null or not found then raise exception 'errors.notAllowed'; end if;
  if p.role = 'owner' then raise exception 'errors.ownerDeletesGym'; end if;
  perform set_config('gymo.deleting_account', 'on', true);

  if p.role = 'staff' then
    delete from public.profiles where id = p.id;
  else
    delete from public.posts where author_id = p.id;
    delete from public.comments where author_id = p.id;
    delete from public.post_likes where profile_id = p.id;
    delete from public.body_logs where member_id = p.id;
    delete from public.food_logs where member_id = p.id;
    delete from public.progress_photos where member_id = p.id;
    delete from public.workout_logs where member_id = p.id;
    delete from private.password_resets where profile_id = p.id;
    update public.profiles
       set auth_user_id = null, must_change_password = false, goal = null, goal_weight_kg = null, height_cm = null
     where id = p.id;
  end if;
  delete from private.gymo_admins where auth_user_id = uid;
  delete from auth.users where id = uid;
  perform set_config('gymo.deleting_account', '', true);
end $$;

-- The owner deletes the gym with everything in it, and their own login. The gym's name must be
-- typed exactly. check_only = true only checks, so the app can remove the photos first.
create function public.delete_my_gym(confirm_name text, check_only boolean default false) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g public.gyms;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if uid is null or not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if trim(coalesce(confirm_name, '')) <> trim(g.name) then raise exception 'errors.gymNameMismatch'; end if;
  if check_only then return; end if;
  perform set_config('gymo.deleting_account', 'on', true);
  update public.subscription_payments set status = 'cancelled', decided_at = now()
   where gym_id = g.id and status = 'pending';
  delete from public.gyms where id = g.id;
  delete from private.gymo_admins where auth_user_id = uid;
  delete from auth.users where id = uid;
  perform set_config('gymo.deleting_account', '', true);
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.admin_set_support_phone(text)', 'public.reset_staff_password(uuid)',
    'public.admin_reset_owner_password(uuid)', 'public.delete_my_account()', 'public.delete_my_gym(text, boolean)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
