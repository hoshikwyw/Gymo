-- Bring a friend. Every member has a code and an invite link (the gym's join link with `ref=`). A
-- friend who joins with it, or whom the front desk adds as "brought by" a member, is remembered. When
-- that friend pays for their first membership, the member who brought them gets free days added to
-- their own membership: as many as the owner chose (0 turns the reward off; who brought whom is still
-- kept). The member gets a push; the owner sees referrals in the monthly report.

alter table public.gyms add column referral_days integer not null default 0 check (referral_days between 0 and 90);

alter table public.profiles add column referral_code text unique check (referral_code ~ '^[A-Z0-9]{6}$');
alter table public.profiles add column referred_by uuid references public.profiles on delete set null;
create index profiles_referred_by on public.profiles (referred_by) where referred_by is not null;

/** A new invite code, like K7Q2MP: no 0/O or 1/I to mix up. */
create function private.new_referral_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  c text;
begin
  loop
    c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 6));
    exit when not exists (select 1 from public.profiles where referral_code = c);
  end loop;
  return c;
end $$;
revoke execute on function private.new_referral_code() from public, anon, authenticated;

update public.profiles set referral_code = private.new_referral_code() where role = 'member';

-- Members get a code; "brought by" must be another member of the same gym.
create function private.profile_referral() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'member' and new.referral_code is null then
    new.referral_code := private.new_referral_code();
  end if;
  if new.referred_by is not null and (new.referred_by = new.id or not exists (
    select 1 from public.profiles where id = new.referred_by and gym_id = new.gym_id and role = 'member')) then
    raise exception 'errors.invalidInput';
  end if;
  return new;
end $$;
revoke execute on function private.profile_referral() from public, anon, authenticated;
create trigger profiles_referral before insert or update of referred_by, role on public.profiles
  for each row execute function private.profile_referral();

-- The code and "brought by" are not edited directly (set_referrer() changes "brought by").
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
     or new.referral_code is distinct from old.referral_code
     or new.referred_by is distinct from old.referred_by
     or new.created_at <> old.created_at then
    raise exception 'errors.notAllowed';
  end if;
  if (new.plan_id is distinct from old.plan_id or new.plan_day <> old.plan_day
      or new.branch_id is distinct from old.branch_id)
     and not private.is_gym_staff(old.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- rewards
create table public.referral_rewards (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  referrer_id uuid references public.profiles on delete set null,
  -- One reward per friend, ever.
  friend_id uuid unique references public.profiles on delete set null,
  days integer not null check (days between 1 and 90),
  payment_id uuid references public.payments on delete set null,
  created_at timestamptz not null default now()
);
create index referral_rewards_gym on public.referral_rewards (gym_id, created_at desc);
alter table public.referral_rewards enable row level security;
create policy "referral reward: the desk, or the two members" on public.referral_rewards for select to authenticated
  using ((select private.is_gym_staff(gym_id))
         or referrer_id = (select private.my_profile_id()) or friend_id = (select private.my_profile_id()));
revoke all on public.referral_rewards from anon, authenticated;
grant select on public.referral_rewards to authenticated;

/**
 * Gives the member who brought `friend` their free days for the friend's first membership payment, once.
 * Nothing when the gym's reward is off or the member is no longer in the gym.
 */
create function private.grant_referral(friend uuid, payment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  f public.profiles;
  r public.profiles;
  days integer;
begin
  select * into f from public.profiles where id = friend;
  if f.referred_by is null or exists (select 1 from public.referral_rewards where friend_id = friend) then return; end if;
  select referral_days into days from public.gyms where id = f.gym_id;
  if coalesce(days, 0) = 0 then return; end if;
  select * into r from public.profiles where id = f.referred_by and gym_id = f.gym_id and role = 'member';
  if not found then return; end if;
  insert into public.referral_rewards (gym_id, referrer_id, friend_id, days, payment_id) values (f.gym_id, r.id, f.id, days, payment);
  update public.profiles set membership_end = greatest(coalesce(membership_end, now()), now()) + make_interval(days => days) where id = r.id;
  perform private.queue_push(array[r.id], 'referralReward',
    jsonb_build_object('name', split_part(f.name, ' ', 1), 'days', days, 'path', '/member/me'));
end $$;
revoke execute on function private.grant_referral(uuid, uuid) from public, anon, authenticated;

-- A friend's first membership payment (not a training pack) rewards whoever brought them.
create function private.payment_referral() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.months is not null and new.member_id is not null
     and (select count(*) from public.payments where member_id = new.member_id and months is not null) = 1 then
    perform private.grant_referral(new.member_id, new.id);
  end if;
  return null;
end $$;
revoke execute on function private.payment_referral() from public, anon, authenticated;
create trigger payments_referral after insert on public.payments
  for each row execute function private.payment_referral();

/**
 * The front desk sets (or clears) who brought a member. Only while it can still count: before the
 * member's first membership payment, or within 7 days of it, and never once a reward was given. Set
 * after that first payment, the reward is given right away.
 */
create function public.set_referrer(member uuid, referrer uuid)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  f public.profiles;
  paid public.payments;
  n integer;
begin
  select * into f from public.profiles where id = set_referrer.member and role = 'member' for update;
  if not found or not private.is_gym_staff(f.gym_id) then raise exception 'errors.notFound'; end if;
  if exists (select 1 from public.referral_rewards where friend_id = f.id) then raise exception 'errors.referralLocked'; end if;
  select count(*) into n from public.payments where member_id = f.id and months is not null;
  select * into paid from public.payments where member_id = f.id and months is not null order by paid_at limit 1;
  if n > 1 or (n = 1 and paid.paid_at < now() - interval '7 days') then raise exception 'errors.referralTooLate'; end if;
  update public.profiles set referred_by = set_referrer.referrer where id = f.id returning * into f;
  if n = 1 and f.referred_by is not null then
    perform private.grant_referral(f.id, paid.id);
  end if;
  return f;
end $$;

-- ---------------------------------------------------------------- joining with a friend's code
drop function public.join_gym(text, text, text);
create function public.join_gym(code text, member_name text, member_phone text, ref text default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g public.gyms;
  p public.profiles;
  key text := private.phone_key(member_phone);
  brought_by uuid;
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
  -- A friend's code from another gym, or one that no longer works, is ignored: joining still works.
  select id into brought_by from public.profiles where gym_id = g.id and role = 'member' and referral_code = upper(trim(coalesce(ref, '')));

  update public.profiles
     set auth_user_id = uid
   where gym_id = g.id and phone_key = key and role in ('member', 'staff') and auth_user_id is null
  returning * into p;
  if found then
    -- Someone the front desk added: remember the friend only if nobody was set and nothing was paid yet.
    if brought_by is not null and brought_by <> p.id and p.role = 'member' and p.referred_by is null
       and not exists (select 1 from public.payments where member_id = p.id and months is not null) then
      update public.profiles set referred_by = brought_by where id = p.id returning * into p;
    end if;
    return p;
  end if;

  if exists (select 1 from public.profiles where gym_id = g.id and phone_key = key) then
    raise exception 'errors.phoneTaken';
  end if;
  insert into public.profiles (gym_id, auth_user_id, role, name, phone, referred_by)
    values (g.id, uid, 'member', trim(member_name), trim(member_phone), brought_by)
    returning * into p;
  return p;
end $$;

-- ---------------------------------------------------------------- what members and the owner see
/** For a member on Me: their code, the gym's reward, the friends they brought and the days earned. */
create function public.my_referrals()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles;
begin
  select * into me from public.profiles where auth_user_id = auth.uid() and role = 'member';
  if not found then raise exception 'errors.notAllowed'; end if;
  return jsonb_build_object(
    'code', me.referral_code,
    'join_code', (select join_code from public.gyms where id = me.gym_id),
    'days', (select referral_days from public.gyms where id = me.gym_id),
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object('name', f.name, 'joined_at', f.created_at, 'days', r.days) order by f.created_at desc)
      from public.profiles f left join public.referral_rewards r on r.friend_id = f.id
      where f.referred_by = me.id), '[]'::jsonb),
    'earned', coalesce((select sum(days) from public.referral_rewards where referrer_id = me.id), 0)
  );
end $$;

/** The month's referrals: friends who joined, rewards given, and who brought the most. Owner only. */
create function public.referral_report(month date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gyms;
  m_from timestamptz;
  m_to timestamptz;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if referral_report.month is null then raise exception 'errors.invalidInput'; end if;
  m_from := date_trunc('month', referral_report.month)::timestamp at time zone g.timezone;
  m_to := (date_trunc('month', referral_report.month) + interval '1 month')::timestamp at time zone g.timezone;
  return jsonb_build_object(
    'joined', (select count(*) from public.profiles where gym_id = g.id and referred_by is not null and created_at >= m_from and created_at < m_to),
    'rewards', (select count(*) from public.referral_rewards where gym_id = g.id and created_at >= m_from and created_at < m_to),
    'days', coalesce((select sum(days) from public.referral_rewards where gym_id = g.id and created_at >= m_from and created_at < m_to), 0),
    'top', coalesce((
      select jsonb_agg(jsonb_build_object('member_id', id, 'name', name, 'friends', friends) order by friends desc, name)
      from (
        select r.id, r.name, count(*)::integer as friends
        from public.profiles f join public.profiles r on r.id = f.referred_by
        where f.gym_id = g.id and f.created_at >= m_from and f.created_at < m_to
        group by r.id, r.name order by friends desc, r.name limit 5
      ) x), '[]'::jsonb)
  );
end $$;

revoke execute on function public.set_referrer(uuid, uuid) from public, anon;
revoke execute on function public.join_gym(text, text, text, text) from public, anon;
revoke execute on function public.my_referrals() from public, anon;
revoke execute on function public.referral_report(date) from public, anon;
grant execute on function public.set_referrer(uuid, uuid) to authenticated;
grant execute on function public.join_gym(text, text, text, text) to authenticated;
grant execute on function public.my_referrals() to authenticated;
grant execute on function public.referral_report(date) to authenticated;
