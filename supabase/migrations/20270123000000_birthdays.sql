-- Birthdays and milestones. A member's birthday (day and month only, no year) is set by the member or
-- the front desk. Each day the desk sees the members to celebrate: birthdays and membership anniversaries
-- from 2 days ago to 7 days ahead, and visit milestones (50, 100, 250, 500, 1000 visits) reached in the
-- last 7 days. The desk greets each one once, by SMS or Viber from the phone or in the app only; the
-- member gets a push. On a birthday the desk can add the owner's gift of free days.

-- ---------------------------------------------------------------- the birthday
alter table public.profiles add column birth_month smallint;
alter table public.profiles add column birth_day smallint;
alter table public.profiles add constraint profiles_birthday check (
  (birth_month is null and birth_day is null)
  or (birth_month between 1 and 12 and birth_day between 1 and
      case when birth_month = 2 then 29 when birth_month in (4, 6, 9, 11) then 30 else 31 end));

-- ---------------------------------------------------------------- the owner's gift
alter table public.gyms add column birthday_gift_days integer not null default 0 check (birthday_gift_days between 0 and 30);

/** The owner sets the free days the desk may give on a member's birthday (0: no gift). */
create function public.set_birthday_gift(days integer)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if set_birthday_gift.days is null or set_birthday_gift.days not between 0 and 30 then raise exception 'errors.invalidInput'; end if;
  update public.gyms set birthday_gift_days = set_birthday_gift.days where id = g.id returning * into g;
  return g;
end $$;

-- ---------------------------------------------------------------- greetings sent
create table public.celebrations (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('birthday', 'visits', 'anniversary')),
  -- Birthday: the year celebrated. Visits: how many. Anniversary: how many years.
  value integer not null check (value between 1 and 10000),
  on_date date not null,
  channel text not null check (channel in ('sms', 'viber', 'app')),
  gift_days integer not null default 0 check (gift_days between 0 and 30),
  sent_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  -- Each occasion is greeted once.
  unique (member_id, kind, value)
);
create index celebrations_gym on public.celebrations (gym_id, created_at desc);
create index celebrations_sent_by on public.celebrations (sent_by);

alter table public.celebrations enable row level security;
create policy "celebration: the desk reads" on public.celebrations for select to authenticated using ((select private.is_gym_staff(gym_id)));
revoke all on public.celebrations from anon, authenticated;
grant select on public.celebrations to authenticated;
create trigger celebrations_locked before insert or update or delete on public.celebrations
  for each row execute function private.block_locked_gym('gym_id');

-- ---------------------------------------------------------------- who to celebrate
/**
 * A gym's occasions around today (in the gym's time zone): birthdays and anniversaries of the first
 * membership payment from 2 days ago to 7 days ahead, and visit milestones reached in the last 7 days.
 * A 29 February birthday is kept on 28 February in other years.
 */
create function private.occasions(gym uuid)
returns table (member_id uuid, kind text, value integer, on_date date)
language sql stable security definer set search_path = '' as $$
  with g as (select id, (now() at time zone timezone)::date as today, timezone from public.gyms where id = gym),
  days as (select (g.today + i)::date as day from g, generate_series(-2, 7) i)
  select p.id, 'birthday', extract(year from x.day)::integer, x.day
  from public.profiles p, days x
  where p.gym_id = gym and p.role = 'member' and p.birth_month is not null
    and extract(month from x.day) = p.birth_month
    and extract(day from x.day) = case
      when p.birth_month = 2 and p.birth_day = 29
           and extract(day from make_date(extract(year from x.day)::integer, 3, 1) - 1) = 28 then 28
      else p.birth_day end
  union all
  select v.member_id, 'visits', v.n::integer, v.day
  from (
    select c.member_id, (c.at at time zone g.timezone)::date as day,
           row_number() over (partition by c.member_id order by c.at) as n
    from public.check_ins c, g
    where c.gym_id = gym
      and c.member_id in (select member_id from public.check_ins where gym_id = gym and at >= now() - interval '8 days')
  ) v, g
  where v.n in (50, 100, 250, 500, 1000) and v.day >= g.today - 7
  union all
  select f.member_id, 'anniversary', (extract(year from x.day) - extract(year from f.first_day))::integer, x.day
  from (
    select pay.member_id, min((pay.paid_at at time zone g.timezone)::date) as first_day
    from public.payments pay, g
    where pay.gym_id = gym and pay.months is not null and pay.member_id is not null
    group by pay.member_id
  ) f, days x
  where extract(month from x.day) = extract(month from f.first_day)
    and extract(day from x.day) = extract(day from f.first_day)
    and extract(year from x.day) > extract(year from f.first_day)
$$;
revoke execute on function private.occasions(uuid) from public, anon, authenticated;

/** For the owner and front desk: the gym's occasions around today, and who greeted each one already. */
create function public.list_celebrations()
returns table (member_id uuid, kind text, value integer, on_date date, greeted_at timestamptz, greeted_by uuid,
               channel text, gift_days integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  gym uuid := private.my_gym_id();
begin
  if gym is null or not private.is_gym_staff(gym) then raise exception 'errors.notAllowed'; end if;
  return query
    select o.member_id, o.kind, o.value, o.on_date, c.created_at, c.sent_by, c.channel, c.gift_days
    from private.occasions(gym) o
    left join public.celebrations c on c.member_id = o.member_id and c.kind = o.kind and c.value = o.value
    order by o.on_date, o.kind;
end $$;

/**
 * The desk greets a member for an occasion (once). `channel`: how the message went ('app': no message
 * from the phone, only the push). On a birthday, `gift` adds the owner's free days to the membership.
 */
create function public.celebrate(member_id uuid, kind text, value integer, channel text, gift boolean default false)
returns public.celebrations
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(celebrate.member_id);
  g public.gyms;
  o record;
  c public.celebrations;
  days integer := 0;
begin
  if celebrate.channel is null or celebrate.channel not in ('sms', 'viber', 'app') then raise exception 'errors.invalidInput'; end if;
  select * into g from public.gyms where id = p.gym_id;
  select * into o from private.occasions(g.id) x
    where x.member_id = p.id and x.kind = celebrate.kind and x.value = celebrate.value;
  if not found then raise exception 'errors.notOccasion'; end if;
  if exists (select 1 from public.celebrations x where x.member_id = p.id and x.kind = celebrate.kind and x.value = celebrate.value) then
    raise exception 'errors.alreadyGreeted';
  end if;
  if coalesce(celebrate.gift, false) then
    if celebrate.kind <> 'birthday' or g.birthday_gift_days = 0 then raise exception 'errors.invalidInput'; end if;
    days := g.birthday_gift_days;
    update public.profiles set membership_end = greatest(coalesce(membership_end, now()), now()) + make_interval(days => days)
      where id = p.id;
  end if;
  insert into public.celebrations (gym_id, member_id, kind, value, on_date, channel, gift_days, sent_by)
    values (g.id, p.id, celebrate.kind, celebrate.value, o.on_date, celebrate.channel, days, private.my_profile_id())
    returning * into c;
  perform private.queue_push(array[p.id], 'celebration',
    jsonb_build_object('kind', celebrate.kind, 'value', celebrate.value, 'gym', g.name, 'days', days, 'path', '/member/today'));
  return c;
end $$;

revoke execute on function public.set_birthday_gift(integer) from public, anon;
revoke execute on function public.list_celebrations() from public, anon;
revoke execute on function public.celebrate(uuid, text, integer, text, boolean) from public, anon;
grant execute on function public.set_birthday_gift(integer) to authenticated;
grant execute on function public.list_celebrations() to authenticated;
grant execute on function public.celebrate(uuid, text, integer, text, boolean) to authenticated;
