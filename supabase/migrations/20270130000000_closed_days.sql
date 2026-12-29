-- Gym closed days: the owner marks days the gym is closed (Thingyan, a power cut, repairs). Everyone in
-- the gym is told. With "add the days to memberships" (the default), each member whose membership was
-- running on those days gets them back: on the first closed day (or at once for days already past),
-- every member gets the closed days their membership covered, minus days they had paused anyway.
-- Removing a closure takes back exactly the days it gave.

create table public.gym_closures (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  starts date not null,
  ends date not null,
  kind text not null default 'other' check (kind in ('holiday', 'power', 'repairs', 'other')),
  reason text not null default '' check (length(reason) <= 100),
  -- Whether members get the closed days added to their membership.
  extend boolean not null default true,
  -- When the days were added (null: not yet, or extend is off).
  applied_at timestamptz,
  created_by uuid references public.profiles on delete set null default private.my_profile_id(),
  created_at timestamptz not null default now(),
  check (ends >= starts and ends - starts < 31)
);
create index gym_closures_gym on public.gym_closures (gym_id, starts desc);

-- The days each member got from a closure, so removing it can take them back.
create table public.closure_extensions (
  closure_id uuid not null references public.gym_closures on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  days integer not null check (days between 1 and 31),
  primary key (closure_id, member_id)
);
create index closure_extensions_member on public.closure_extensions (member_id);

alter table public.gym_closures enable row level security;
alter table public.closure_extensions enable row level security;
create policy "closure: gym reads" on public.gym_closures for select to authenticated
  using (gym_id = (select private.my_gym_id()));
create policy "closure extension: own or as staff" on public.closure_extensions for select to authenticated
  using (member_id = (select private.my_profile_id())
         or exists (select 1 from public.gym_closures c where c.id = closure_id and private.is_gym_staff(c.gym_id)));
-- Written only by the functions below.
revoke insert, update, delete on public.gym_closures, public.closure_extensions from authenticated, anon;
-- A read-only gym (its Gymo plan ended) cannot add or remove closed days.
create trigger gym_closures_locked before insert or update or delete on public.gym_closures
  for each row execute function private.block_locked_gym('gym_id');

/**
 * Adds the closed days to the memberships that were running on them: for each member, the closed days
 * up to their end date that were not inside one of their pauses.
 */
create function private.apply_closure(closure_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.gym_closures;
  tz text;
  m record;
begin
  select * into c from public.gym_closures where id = apply_closure.closure_id for update;
  if not found or not c.extend or c.applied_at is not null then return; end if;
  select timezone into tz from public.gyms where id = c.gym_id;
  for m in
    select p.id, (
      select count(*)::integer from generate_series(c.starts, c.ends, interval '1 day') d
      where d::date <= (p.membership_end at time zone tz)::date
        and not exists (
          select 1 from public.membership_pauses z
          where z.member_id = p.id and d::date between z.starts and coalesce(z.resumed_on - 1, z.ends))
    ) as days
    from public.profiles p
    where p.gym_id = c.gym_id and p.role = 'member' and p.membership_end is not null
      and (p.membership_end at time zone tz)::date >= c.starts
  loop
    continue when m.days = 0;
    insert into public.closure_extensions (closure_id, member_id, days) values (c.id, m.id, m.days);
    update public.profiles set membership_end = membership_end + make_interval(days => m.days) where id = m.id;
    perform private.queue_push(array[m.id], 'closureDays', jsonb_build_object(
      'days', m.days, 'date', (select (membership_end at time zone tz)::date from public.profiles where id = m.id), 'path', '/member/me'));
  end loop;
  update public.gym_closures set applied_at = now() where id = c.id;
end $$;

/** Every closure whose first day has come in its gym's calendar. Run by pg_cron every hour. */
create function private.apply_due_closures() returns void
language plpgsql security definer set search_path = '' as $$
declare
  c record;
begin
  for c in
    select x.id from public.gym_closures x
    where x.extend and x.applied_at is null and x.starts <= private.gym_today(x.gym_id)
  loop
    perform private.apply_closure(c.id);
  end loop;
end $$;

/** The owner marks days the gym is closed and tells everyone. Returns the closure. */
create function public.add_closure(starts date, ends date, kind text default 'other', reason text default '', extend boolean default true)
returns public.gym_closures
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  today date;
  c public.gym_closures;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  today := private.gym_today(g);
  if add_closure.starts is null or add_closure.ends is null or add_closure.ends < add_closure.starts
     or add_closure.ends - add_closure.starts >= 31 or add_closure.starts < today - 60 or add_closure.starts > today + 365
     or add_closure.kind is null or add_closure.kind not in ('holiday', 'power', 'repairs', 'other')
     or length(coalesce(add_closure.reason, '')) > 100 then
    raise exception 'errors.invalidInput';
  end if;
  if exists (select 1 from public.gym_closures x where x.gym_id = g
             and x.starts <= add_closure.ends and x.ends >= add_closure.starts) then
    raise exception 'errors.closureOverlap';
  end if;
  insert into public.gym_closures (gym_id, starts, ends, kind, reason, extend)
    values (g, add_closure.starts, add_closure.ends, add_closure.kind, trim(coalesce(add_closure.reason, '')), coalesce(add_closure.extend, true))
    returning * into c;
  perform private.queue_push(
    array(select id from public.profiles where gym_id = g and role = 'member' and auth_user_id is not null),
    'gymClosed', jsonb_build_object('starts', c.starts, 'ends', c.ends, 'kind', c.kind, 'reason', c.reason, 'extend', c.extend, 'path', '/member/today'));
  perform private.queue_push(
    array(select id from public.profiles where gym_id = g and role = 'staff' and auth_user_id is not null),
    'gymClosed', jsonb_build_object('starts', c.starts, 'ends', c.ends, 'kind', c.kind, 'reason', c.reason, 'extend', c.extend, 'path', '/owner/dashboard/closures'));
  if c.starts <= today then
    perform private.apply_closure(c.id);
    select * into c from public.gym_closures where id = c.id;
  end if;
  return c;
end $$;

/** The owner removes a closure (added by mistake, or the gym opens after all): the days it gave are taken back. */
create function public.remove_closure(closure_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.gym_closures;
begin
  select * into c from public.gym_closures where id = remove_closure.closure_id for update;
  if not found or not private.is_gym_owner(c.gym_id) then raise exception 'errors.notAllowed'; end if;
  update public.profiles p set membership_end = p.membership_end - make_interval(days => e.days)
    from public.closure_extensions e where e.closure_id = c.id and e.member_id = p.id;
  delete from public.gym_closures where id = c.id;
  return c.id;
end $$;

revoke execute on function private.apply_closure(uuid) from public, anon, authenticated;
revoke execute on function private.apply_due_closures() from public, anon, authenticated;
revoke execute on function public.add_closure(date, date, text, text, boolean) from public, anon;
revoke execute on function public.remove_closure(uuid) from public, anon;
grant execute on function public.add_closure(date, date, text, text, boolean) to authenticated;
grant execute on function public.remove_closure(uuid) to authenticated;

select cron.schedule('gymo-closures', '5 * * * *', 'select private.apply_due_closures()');
