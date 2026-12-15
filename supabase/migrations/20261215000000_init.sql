-- Gymo initial schema.
--
-- Shapes follow src/data/types.ts. Every table has row level security:
--   * a member sees their own data and the gym's shared content (plans, exercises, posts);
--   * the gym owner sees and manages everything in their gym;
--   * nobody sees another gym.
-- Changes that touch several rows or need server checks (joining, renewing, check-in,
-- finishing a workout) go through security definer functions at the end of this file.
-- Errors raised for the app use an i18n key as the message (e.g. 'errors.expired').

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('owner', 'member');
create type public.payment_method as enum ('cash', 'kbzpay', 'wavepay', 'ayapay');
create type public.muscle_group as enum ('chest', 'back', 'legs', 'shoulders', 'arms', 'core', 'cardio', 'full');
create type public.plan_level as enum ('beginner', 'intermediate', 'advanced');
create type public.post_kind as enum ('food', 'progress', 'goal', 'general');
create type public.meal as enum ('breakfast', 'lunch', 'dinner', 'snack');

-- Helpers live in a schema the API does not expose.
create schema if not exists private;
grant usage on schema private to authenticated, anon;

-- Myanmar numbers are written many ways (09 123 456 789, +95 9 123…, 9591…).
-- phone_key reduces them to digits starting with 959 so they can be matched.
create function private.phone_key(p text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select case when d like '09%' then '959' || substr(d, 3) else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) s
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.gyms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  join_code text not null unique check (join_code ~ '^[A-Z0-9]{4,10}$'),
  phone text not null default '',
  address text not null default '',
  pricing jsonb not null default '[{"months":1,"price":50000},{"months":3,"price":135000},{"months":6,"price":250000},{"months":12,"price":450000}]'
    check (jsonb_typeof(pricing) = 'array'),
  timezone text not null default 'Asia/Yangon',
  created_at timestamptz not null default now()
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  level public.plan_level not null default 'beginner',
  -- [{ "title": "Day A", "items": [{ "exerciseId": "<uuid>", "sets": 3, "reps": "8-10" }] }]
  days jsonb not null default '[]' check (jsonb_typeof(days) = 'array'),
  created_at timestamptz not null default now()
);

-- One row per person in a gym. auth_user_id is null for members the owner added
-- who have not installed the app yet; joining with the same phone links them.
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  auth_user_id uuid unique references auth.users on delete set null,
  role public.app_role not null,
  name text not null check (length(trim(name)) between 1 and 80),
  phone text not null default '',
  phone_key text generated always as (private.phone_key(phone)) stored,
  created_at timestamptz not null default now(),
  membership_end timestamptz,
  plan_id uuid references public.plans on delete set null,
  plan_day integer not null default 0 check (plan_day >= 0),
  goal text check (length(goal) <= 200),
  goal_weight_kg numeric(5, 1) check (goal_weight_kg between 20 and 400),
  height_cm numeric(5, 1) check (height_cm between 50 and 260)
);
create unique index profiles_gym_phone_key on public.profiles (gym_id, phone_key) where phone_key <> '';
create index profiles_gym_id on public.profiles (gym_id);
create index profiles_plan_id on public.profiles (plan_id);

-- Helpers used by the policies. security definer so they can read profiles without
-- running into profiles' own policies.
create function private.my_profile_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.profiles where auth_user_id = (select auth.uid())
$$;

create function private.my_gym_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select gym_id from public.profiles where auth_user_id = (select auth.uid())
$$;

create function private.is_gym_owner(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where auth_user_id = (select auth.uid()) and gym_id = g and role = 'owner'
  )
$$;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  amount integer not null check (amount >= 0),
  method public.payment_method not null,
  months integer not null check (months between 1 and 36),
  paid_at timestamptz not null default now()
);
create index payments_gym_paid on public.payments (gym_id, paid_at desc);
create index payments_member on public.payments (member_id);

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  name text not null check (length(trim(name)) between 1 and 80),
  name_my text,
  muscle public.muscle_group not null,
  video_url text,
  notes text,
  created_at timestamptz not null default now()
);
create index exercises_gym on public.exercises (gym_id);
create index plans_gym on public.plans (gym_id);
alter table public.plans alter column gym_id set default private.my_gym_id();

create table public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  plan_id uuid references public.plans on delete set null,
  day_index integer not null,
  completed text[] not null default '{}',
  done_at timestamptz not null default now()
);
create index workout_logs_member on public.workout_logs (member_id, done_at desc);
create index workout_logs_gym on public.workout_logs (gym_id);

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  at timestamptz not null default now()
);
create index check_ins_gym on public.check_ins (gym_id, at desc);
create index check_ins_member on public.check_ins (member_id, at desc);

create table public.body_logs (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  member_id uuid not null references public.profiles on delete cascade default private.my_profile_id(),
  date timestamptz not null default now(),
  weight_kg numeric(5, 1) not null check (weight_kg between 20 and 400),
  waist_cm numeric(5, 1) check (waist_cm between 30 and 300)
);
create index body_logs_member on public.body_logs (member_id, date);
create index body_logs_gym on public.body_logs (gym_id);

create table public.food_logs (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  member_id uuid not null references public.profiles on delete cascade default private.my_profile_id(),
  date date not null,
  meal public.meal not null,
  name text not null check (length(trim(name)) between 1 and 120),
  kcal integer check (kcal between 0 and 10000),
  photo_path text,
  created_at timestamptz not null default now()
);
create index food_logs_member_date on public.food_logs (member_id, date);
create index food_logs_gym on public.food_logs (gym_id);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  author_id uuid not null references public.profiles on delete cascade default private.my_profile_id(),
  kind public.post_kind not null default 'general',
  text text not null default '' check (length(text) <= 2000),
  photo_path text,
  created_at timestamptz not null default now(),
  check (length(trim(text)) > 0 or photo_path is not null)
);
create index posts_gym_created on public.posts (gym_id, created_at desc);
create index posts_author on public.posts (author_id);

create table public.post_likes (
  post_id uuid not null references public.posts on delete cascade,
  profile_id uuid not null references public.profiles on delete cascade default private.my_profile_id(),
  created_at timestamptz not null default now(),
  primary key (post_id, profile_id)
);
create index post_likes_profile on public.post_likes (profile_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  author_id uuid not null references public.profiles on delete cascade default private.my_profile_id(),
  text text not null check (length(trim(text)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index comments_post on public.comments (post_id, created_at);
create index comments_author on public.comments (author_id);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null default '' check (length(body) <= 2000),
  created_at timestamptz not null default now()
);
create index announcements_gym on public.announcements (gym_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Integrity triggers
-- ---------------------------------------------------------------------------

-- Members may edit their own name, phone and goals, but not their membership,
-- role or plan. Owners may also set the plan. Server functions (which run as the
-- table owner, not as 'authenticated') are not limited.
create function private.guard_profile_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.id <> old.id or new.gym_id <> old.gym_id or new.role <> old.role
     or new.auth_user_id is distinct from old.auth_user_id
     or new.membership_end is distinct from old.membership_end
     or new.created_at <> old.created_at then
    raise exception 'errors.notAllowed';
  end if;
  if (new.plan_id is distinct from old.plan_id or new.plan_day <> old.plan_day)
     and not private.is_gym_owner(old.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function private.guard_profile_update();

-- A member's plan must belong to their own gym.
create function private.check_profile_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.plan_id is not null
     and not exists (select 1 from public.plans where id = new.plan_id and gym_id = new.gym_id) then
    raise exception 'errors.notFound';
  end if;
  return new;
end $$;

create trigger profiles_plan_same_gym before insert or update of plan_id on public.profiles
  for each row execute function private.check_profile_plan();

-- An exercise used in a plan cannot be deleted (the plan would show a blank row).
create function private.block_used_exercise() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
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

create trigger exercises_in_use before delete on public.exercises
  for each row execute function private.block_used_exercise();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.gyms enable row level security;
alter table public.profiles enable row level security;
alter table public.payments enable row level security;
alter table public.exercises enable row level security;
alter table public.plans enable row level security;
alter table public.workout_logs enable row level security;
alter table public.check_ins enable row level security;
alter table public.body_logs enable row level security;
alter table public.food_logs enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.comments enable row level security;
alter table public.announcements enable row level security;

-- gyms: everyone in the gym reads it, the owner edits it. Created by create_gym().
create policy "gym: members read" on public.gyms for select to authenticated
  using (id = (select private.my_gym_id()));
create policy "gym: owner edits" on public.gyms for update to authenticated
  using ((select private.is_gym_owner(id))) with check ((select private.is_gym_owner(id)));

-- profiles: you read yourself; the owner reads and manages members.
-- Other members' names come from list_gym_people(), which leaves out phones and payments.
create policy "profile: read self or as owner" on public.profiles for select to authenticated
  using (auth_user_id = (select auth.uid()) or (select private.is_gym_owner(gym_id)));
create policy "profile: owner adds members" on public.profiles for insert to authenticated
  with check ((select private.is_gym_owner(gym_id)) and role = 'member' and auth_user_id is null);
create policy "profile: edit self or as owner" on public.profiles for update to authenticated
  using (auth_user_id = (select auth.uid()) or (select private.is_gym_owner(gym_id)))
  with check (auth_user_id = (select auth.uid()) or (select private.is_gym_owner(gym_id)));
create policy "profile: owner removes members" on public.profiles for delete to authenticated
  using ((select private.is_gym_owner(gym_id)) and role = 'member');

-- payments: written only by renew_membership().
create policy "payment: read own or as owner" on public.payments for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_owner(gym_id)));

-- exercises and plans: the gym reads, the owner writes.
create policy "exercise: gym reads" on public.exercises for select to authenticated
  using (gym_id = (select private.my_gym_id()));
create policy "exercise: owner inserts" on public.exercises for insert to authenticated
  with check ((select private.is_gym_owner(gym_id)));
create policy "exercise: owner updates" on public.exercises for update to authenticated
  using ((select private.is_gym_owner(gym_id))) with check ((select private.is_gym_owner(gym_id)));
create policy "exercise: owner deletes" on public.exercises for delete to authenticated
  using ((select private.is_gym_owner(gym_id)));

create policy "plan: gym reads" on public.plans for select to authenticated
  using (gym_id = (select private.my_gym_id()));
create policy "plan: owner inserts" on public.plans for insert to authenticated
  with check ((select private.is_gym_owner(gym_id)));
create policy "plan: owner updates" on public.plans for update to authenticated
  using ((select private.is_gym_owner(gym_id))) with check ((select private.is_gym_owner(gym_id)));
create policy "plan: owner deletes" on public.plans for delete to authenticated
  using ((select private.is_gym_owner(gym_id)));

-- workout logs and check-ins: written by finish_workout() and check_in().
create policy "workout log: read own or as owner" on public.workout_logs for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_owner(gym_id)));
create policy "check-in: read own or as owner" on public.check_ins for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_owner(gym_id)));

-- body logs: the member writes their own; the owner (coach) can read them.
create policy "body log: read own or as owner" on public.body_logs for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_owner(gym_id)));
create policy "body log: add own" on public.body_logs for insert to authenticated
  with check (member_id = (select private.my_profile_id()) and gym_id = (select private.my_gym_id()));
create policy "body log: delete own" on public.body_logs for delete to authenticated
  using (member_id = (select private.my_profile_id()));

-- food logs: private to the member.
create policy "food log: read own" on public.food_logs for select to authenticated
  using (member_id = (select private.my_profile_id()));
create policy "food log: add own" on public.food_logs for insert to authenticated
  with check (member_id = (select private.my_profile_id()) and gym_id = (select private.my_gym_id()));
create policy "food log: delete own" on public.food_logs for delete to authenticated
  using (member_id = (select private.my_profile_id()));

-- community
create policy "post: gym reads" on public.posts for select to authenticated
  using (gym_id = (select private.my_gym_id()));
create policy "post: add own" on public.posts for insert to authenticated
  with check (author_id = (select private.my_profile_id()) and gym_id = (select private.my_gym_id()));
create policy "post: author or owner deletes" on public.posts for delete to authenticated
  using (author_id = (select private.my_profile_id()) or (select private.is_gym_owner(gym_id)));

create policy "like: gym reads" on public.post_likes for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "like: add own" on public.post_likes for insert to authenticated
  with check (profile_id = (select private.my_profile_id())
              and exists (select 1 from public.posts p where p.id = post_id));
create policy "like: remove own" on public.post_likes for delete to authenticated
  using (profile_id = (select private.my_profile_id()));

create policy "comment: gym reads" on public.comments for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "comment: add own" on public.comments for insert to authenticated
  with check (author_id = (select private.my_profile_id())
              and exists (select 1 from public.posts p where p.id = post_id));
create policy "comment: author or owner deletes" on public.comments for delete to authenticated
  using (author_id = (select private.my_profile_id())
         or exists (select 1 from public.posts p where p.id = post_id and private.is_gym_owner(p.gym_id)));

create policy "announcement: gym reads" on public.announcements for select to authenticated
  using (gym_id = (select private.my_gym_id()));
create policy "announcement: owner inserts" on public.announcements for insert to authenticated
  with check ((select private.is_gym_owner(gym_id)));
create policy "announcement: owner deletes" on public.announcements for delete to authenticated
  using ((select private.is_gym_owner(gym_id)));

-- ---------------------------------------------------------------------------
-- Server functions (called with supabase.rpc)
-- ---------------------------------------------------------------------------

create function private.new_join_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0/O, 1/I
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.gyms where join_code = code);
  end loop;
  return code;
end $$;

-- Name of the gym for a join code, so the app can check the code before signing up.
create function public.gym_by_code(code text) returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name from public.gyms g where g.join_code = upper(trim(code))
$$;

-- A new owner creates their gym. The signed-in account must not belong to a gym yet.
create function public.create_gym(gym_name text, owner_name text, owner_phone text)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g public.gyms;
  p public.profiles;
begin
  if uid is null then raise exception 'errors.notAllowed'; end if;
  if exists (select 1 from public.profiles where auth_user_id = uid) then
    raise exception 'errors.alreadyInGym';
  end if;
  if coalesce(trim(gym_name), '') = '' or coalesce(trim(owner_name), '') = '' then
    raise exception 'errors.required';
  end if;
  insert into public.gyms (name, join_code, phone)
    values (trim(gym_name), private.new_join_code(), trim(coalesce(owner_phone, '')))
    returning * into g;
  insert into public.profiles (gym_id, auth_user_id, role, name, phone)
    values (g.id, uid, 'owner', trim(owner_name), trim(coalesce(owner_phone, '')))
    returning * into p;
  return p;
end $$;

-- A member joins with the gym's code. If the owner already added someone with this
-- phone who has no app account yet, the account is linked to that profile.
create function public.join_gym(code text, member_name text, member_phone text)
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
   where gym_id = g.id and phone_key = key and role = 'member' and auth_user_id is null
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

-- Names of everyone in the caller's gym, for posts and comments.
create function public.list_gym_people()
returns table (id uuid, name text, role public.app_role)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.role from public.profiles p where p.gym_id = private.my_gym_id()
$$;

-- The owner records a payment. Membership is extended from today or from the
-- current end date, whichever is later.
create function public.renew_membership(member_id uuid, months integer, amount integer, method public.payment_method)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = member_id for update;
  if not found or not private.is_gym_owner(p.gym_id) or p.role <> 'member' then
    raise exception 'errors.notAllowed';
  end if;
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

-- The signed-in member finishes today's workout: log it and move to the next day of the plan.
create function public.finish_workout(completed text[])
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  pl public.plans;
  n integer;
  d integer;
begin
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found then raise exception 'errors.notAllowed'; end if;
  select * into pl from public.plans where id = p.plan_id;
  if not found then raise exception 'errors.noPlan'; end if;
  n := jsonb_array_length(pl.days);
  if n = 0 then raise exception 'errors.noPlan'; end if;
  d := p.plan_day % n;
  insert into public.workout_logs (gym_id, member_id, plan_id, day_index, completed)
    values (p.gym_id, p.id, pl.id, d, coalesce(completed, '{}'));
  update public.profiles set plan_day = (d + 1) % n where id = p.id returning * into p;
  return p;
end $$;

-- The signed-in member checks in, once per day (in the gym's time zone), only while paid up.
create function public.check_in()
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  tz text;
  ci public.check_ins;
begin
  -- Locking the profile row stops two quick taps from checking in twice.
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found or p.role <> 'member' then raise exception 'errors.notAllowed'; end if;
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

-- Like or unlike a post. Runs as the caller, so the like policies apply.
create function public.toggle_like(post_id uuid) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := private.my_profile_id();
begin
  delete from public.post_likes l where l.post_id = toggle_like.post_id and l.profile_id = me;
  if found then return false; end if;
  insert into public.post_likes (post_id, profile_id) values (toggle_like.post_id, me);
  return true;
end $$;

-- Only signed-in users may call the app functions; gym_by_code is also open to
-- signed-out visitors so the join screen can check a code.
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on all functions in schema private to authenticated;
grant execute on function public.gym_by_code(text) to anon;
-- phone_key is used by a generated column, so whoever writes profiles needs it.
grant execute on function private.phone_key(text) to anon;

-- ---------------------------------------------------------------------------
-- Photo storage: photos/<gym id>/<profile id>/<file>.jpg
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "photos: gym reads" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select private.my_gym_id())::text);
create policy "photos: upload own" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = (select private.my_gym_id())::text
    and (storage.foldername(name))[2] = (select private.my_profile_id())::text
  );
create policy "photos: delete own or as owner" on storage.objects for delete to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = (select private.my_gym_id())::text
    and ((storage.foldername(name))[2] = (select private.my_profile_id())::text
         or (select private.is_gym_owner(private.my_gym_id())))
  );
