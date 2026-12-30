-- Challenges and badges: the owner sets a challenge, such as "come 12 days in January". Every member
-- takes part; a day counts once however many check-ins. On the check-in that reaches the goal the
-- member earns the challenge's badge and is told. Badges show on Me and next to names on the
-- leaderboard (not for members who keep their name off it).

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  title text not null check (length(title) between 1 and 60),
  -- Days at the gym to reach.
  goal integer not null check (goal between 1 and 100),
  starts date not null,
  ends date not null,
  icon text not null default 'medal' check (icon in ('medal', 'trophy', 'flame', 'star', 'bolt')),
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  check (ends >= starts and ends - starts <= 92 and goal <= ends - starts + 1)
);
create index challenges_gym on public.challenges (gym_id, starts desc);

create table public.challenge_badges (
  challenge_id uuid not null references public.challenges on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  earned_at timestamptz not null default now(),
  primary key (challenge_id, member_id)
);
create index challenge_badges_member on public.challenge_badges (member_id);

alter table public.challenges enable row level security;
alter table public.challenge_badges enable row level security;
create policy "challenge: gym reads" on public.challenges for select to authenticated
  using (gym_id = (select private.my_gym_id()));
-- Everyone in the gym sees badges, except of members who keep their name off the leaderboard (they and
-- the owner and desk still do).
-- (Members cannot read each other's profiles, so a helper says who is on the leaderboard.)
create function private.on_leaderboard(member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not hide_from_leaderboard from public.profiles where id = member
$$;
create policy "badge: gym reads" on public.challenge_badges for select to authenticated
  using (exists (
    select 1 from public.challenges c
    where c.id = challenge_badges.challenge_id and c.gym_id = (select private.my_gym_id())
      and (challenge_badges.member_id = (select private.my_profile_id()) or private.is_gym_staff(c.gym_id)
           or private.on_leaderboard(challenge_badges.member_id))));
revoke insert, update, delete on public.challenges, public.challenge_badges from authenticated, anon;
create trigger challenges_locked before insert or update or delete on public.challenges
  for each row execute function private.block_locked_gym('gym_id');

/** The days a member came to the gym during a challenge (in the gym's calendar). */
create function private.challenge_days(c public.challenges, member uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct (x.at at time zone g.timezone)::date)::integer
  from public.check_ins x join public.gyms g on g.id = x.gym_id
  where x.gym_id = c.gym_id and x.member_id = member
    and (x.at at time zone g.timezone)::date between c.starts and c.ends
$$;

/** Gives a member the badge if they reached the goal and don't have it yet, and tells them. */
create function private.maybe_award(c public.challenges, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.challenge_days(c, member) < c.goal then return; end if;
  insert into public.challenge_badges (challenge_id, member_id) values (c.id, member) on conflict do nothing;
  if found then
    perform private.queue_push(array[member], 'badgeEarned', jsonb_build_object('title', c.title, 'goal', c.goal, 'path', '/member/me'));
  end if;
end $$;

/** A check-in during a challenge may reach its goal. */
create function private.award_on_check_in() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c public.challenges;
  day date;
begin
  if new.member_id is null then return new; end if;
  select (new.at at time zone timezone)::date into day from public.gyms where id = new.gym_id;
  for c in select * from public.challenges where gym_id = new.gym_id and day between starts and ends loop
    perform private.maybe_award(c, new.member_id);
  end loop;
  return new;
end $$;
create trigger check_ins_award after insert on public.check_ins
  for each row execute function private.award_on_check_in();

/**
 * The owner sets a challenge and every member with the app is told. Members who already reached the
 * goal (a challenge that started earlier) get the badge at once.
 */
create function public.add_challenge(title text, goal integer, starts date, ends date, icon text default 'medal')
returns public.challenges
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  today date;
  c public.challenges;
  m record;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  today := private.gym_today(g);
  if add_challenge.title is null or length(trim(add_challenge.title)) not between 1 and 60
     or add_challenge.goal is null or add_challenge.goal not between 1 and 100
     or add_challenge.starts is null or add_challenge.ends is null or add_challenge.ends < add_challenge.starts
     or add_challenge.ends - add_challenge.starts > 92 or add_challenge.goal > add_challenge.ends - add_challenge.starts + 1
     or add_challenge.ends < today or add_challenge.starts > today + 365
     or add_challenge.icon is null or add_challenge.icon not in ('medal', 'trophy', 'flame', 'star', 'bolt') then
    raise exception 'errors.invalidInput';
  end if;
  insert into public.challenges (gym_id, title, goal, starts, ends, icon, created_by)
    values (g, trim(add_challenge.title), add_challenge.goal, add_challenge.starts, add_challenge.ends, add_challenge.icon, private.my_profile_id())
    returning * into c;
  perform private.queue_push(
    array(select id from public.profiles where gym_id = g and role = 'member' and auth_user_id is not null),
    'challengeNew', jsonb_build_object('title', c.title, 'goal', c.goal, 'starts', c.starts, 'ends', c.ends, 'path', '/member/today'));
  if c.starts <= today then
    for m in select id from public.profiles where gym_id = g and role = 'member' loop
      perform private.maybe_award(c, m.id);
    end loop;
  end if;
  return c;
end $$;

/** The owner removes a challenge (with its badges). */
create function public.remove_challenge(challenge_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.challenges;
begin
  select * into c from public.challenges x where x.id = remove_challenge.challenge_id;
  if not found or not private.is_gym_owner(c.gym_id) then raise exception 'errors.notAllowed'; end if;
  delete from public.challenges where id = c.id;
  return c.id;
end $$;

revoke execute on function private.challenge_days(public.challenges, uuid) from public, anon, authenticated;
revoke execute on function private.on_leaderboard(uuid) from public, anon;
grant execute on function private.on_leaderboard(uuid) to authenticated;
revoke execute on function private.maybe_award(public.challenges, uuid) from public, anon, authenticated;
revoke execute on function private.award_on_check_in() from public, anon, authenticated;
revoke execute on function public.add_challenge(text, integer, date, date, text) from public, anon;
revoke execute on function public.remove_challenge(uuid) from public, anon;
grant execute on function public.add_challenge(text, integer, date, date, text) to authenticated;
grant execute on function public.remove_challenge(uuid) to authenticated;
