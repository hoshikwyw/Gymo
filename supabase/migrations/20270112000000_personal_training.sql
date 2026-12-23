-- Personal training. The owner lists the gym's training packs (for example 10 sessions for 250,000 Ks,
-- used within 60 days). The front desk sells one to a member with a coach's name: the money is a
-- payment like a renewal (it counts in income and the wallet checks) but it does not extend the
-- membership. After each session the front desk ticks it off, the member gets a push with how many
-- are left, and a mistake can be undone the same day. The owner's report shows each coach's sessions
-- and sales, and how many paid sessions are still owed.

-- ---------------------------------------------------------------- payments for training
-- A payment is for months of membership or for a training pack, never both.
alter table public.payments alter column months drop not null;
alter table public.payments add column pt_sessions integer check (pt_sessions between 1 and 100);
alter table public.payments add constraint payments_months_or_training check ((months is null) <> (pt_sessions is null));

-- The "renewed" push is for membership payments only.
create or replace function private.push_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  last_day date;
begin
  if new.months is null then return null; end if;
  select (p.membership_end at time zone g.timezone)::date into last_day
  from public.profiles p join public.gyms g on g.id = p.gym_id
  where p.id = new.member_id and p.membership_end is not null;
  if last_day is not null then
    perform private.queue_push(array[new.member_id], 'renewed', jsonb_build_object('date', last_day, 'path', '/member/me'));
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- the gym's packs (owner)
create table public.pt_packages (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  name text not null check (length(trim(name)) between 1 and 60),
  sessions integer not null check (sessions between 1 and 100),
  price integer not null check (price between 0 and 100000000),
  -- Days to use it from the day it is sold; null: no time limit.
  days integer check (days between 1 and 730),
  created_at timestamptz not null default clock_timestamp()
);
create index pt_packages_gym on public.pt_packages (gym_id, created_at);
alter table public.pt_packages enable row level security;
create policy "training pack: gym reads" on public.pt_packages for select to authenticated
  using (gym_id = (select private.my_gym_id()));
create policy "training pack: owner adds" on public.pt_packages for insert to authenticated
  with check ((select private.is_gym_owner(gym_id)));
create policy "training pack: owner edits" on public.pt_packages for update to authenticated
  using ((select private.is_gym_owner(gym_id))) with check ((select private.is_gym_owner(gym_id)));
create policy "training pack: owner deletes" on public.pt_packages for delete to authenticated
  using ((select private.is_gym_owner(gym_id)));
grant select, insert, update, delete on public.pt_packages to authenticated;
revoke all on public.pt_packages from anon;
create trigger pt_packages_locked before insert or update or delete on public.pt_packages
  for each row execute function private.block_locked_gym('gym_id');

-- ---------------------------------------------------------------- packs sold to members
-- A copy of the pack as sold: changing or deleting the gym's pack later changes nothing here.
create table public.pt_packs (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  name text not null,
  coach text not null default '' check (length(coach) <= 60),
  sessions integer not null check (sessions between 1 and 100),
  used integer not null default 0,
  price integer not null check (price >= 0),
  -- The last day it can be used, in the gym's time zone; null: no time limit.
  ends_on date,
  payment_id uuid references public.payments on delete set null,
  sold_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  check (used between 0 and sessions)
);
create index pt_packs_member on public.pt_packs (member_id, created_at desc);
create index pt_packs_gym on public.pt_packs (gym_id, created_at);

create table public.pt_sessions (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  pack_id uuid not null references public.pt_packs on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  coach text not null default '',
  at timestamptz not null default clock_timestamp(),
  marked_by uuid references public.profiles on delete set null
);
create index pt_sessions_pack on public.pt_sessions (pack_id, at desc);
create index pt_sessions_gym on public.pt_sessions (gym_id, at);

alter table public.pt_packs enable row level security;
alter table public.pt_sessions enable row level security;
create policy "training: own or front desk reads" on public.pt_packs for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_staff(gym_id)));
create policy "training session: own or front desk reads" on public.pt_sessions for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_staff(gym_id)));
grant select on public.pt_packs, public.pt_sessions to authenticated;
revoke all on public.pt_packs, public.pt_sessions from anon;
create trigger pt_packs_locked before insert or update or delete on public.pt_packs
  for each row execute function private.block_locked_gym('gym_id');
create trigger pt_sessions_locked before insert or update or delete on public.pt_sessions
  for each row execute function private.block_locked_gym('gym_id');

-- ---------------------------------------------------------------- selling (front desk)
-- Like renew_membership(): the amount defaults to the pack's price, a wallet payment can have a
-- screenshot and transaction number, and it is recorded at the branch the front desk is at.
create function public.sell_pt_pack(
  member_id uuid, pt_package uuid, method public.payment_method, coach text default '', amount integer default null,
  proof text default null, transaction_no text default null, allow_repeat boolean default false, at_branch uuid default null)
returns public.pt_packs
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(sell_pt_pack.member_id);
  k public.pt_packages;
  pay uuid;
  pack public.pt_packs;
  price integer;
  no text := case when sell_pt_pack.method <> 'cash' then private.clean_transaction_no(sell_pt_pack.transaction_no) end;
begin
  select * into k from public.pt_packages where id = sell_pt_pack.pt_package and gym_id = p.gym_id;
  if not found then raise exception 'errors.notFound'; end if;
  price := coalesce(sell_pt_pack.amount, k.price);
  if price < 0 or length(coalesce(sell_pt_pack.coach, '')) > 60 then raise exception 'errors.invalidInput'; end if;
  if proof is not null then perform private.check_proof(proof); end if;
  if not coalesce(allow_repeat, false) and exists (
    select 1 from public.payments x
    where x.gym_id = p.gym_id and x.method = sell_pt_pack.method and x.transaction_no = no
  ) then
    raise exception 'errors.transactionUsed';
  end if;
  insert into public.payments (gym_id, member_id, amount, method, pt_sessions, proof_path, transaction_no, branch_id)
    values (p.gym_id, p.id, price, sell_pt_pack.method, k.sessions, proof, no, at_branch)
  returning id into pay;
  insert into public.pt_packs (gym_id, member_id, name, coach, sessions, price, ends_on, payment_id, sold_by)
    values (p.gym_id, p.id, k.name, trim(coalesce(sell_pt_pack.coach, '')), k.sessions, price,
            private.gym_today(p.gym_id) + k.days - 1, pay, private.my_profile_id())
  returning * into pack;
  return pack;
end $$;

-- ---------------------------------------------------------------- ticking sessions off
-- One session used, with the coach who took it (default: the pack's coach). The member hears how many
-- are left.
create function public.use_pt_session(pack uuid, coach text default null)
returns public.pt_packs
language plpgsql security definer set search_path = '' as $$
declare
  k public.pt_packs;
  who text;
begin
  select * into k from public.pt_packs where id = use_pt_session.pack for update;
  if not found or not private.is_gym_staff(k.gym_id) then raise exception 'errors.notAllowed'; end if;
  if k.used >= k.sessions then raise exception 'errors.ptUsedUp'; end if;
  if k.ends_on < private.gym_today(k.gym_id) then raise exception 'errors.ptExpired'; end if;
  who := coalesce(nullif(trim(use_pt_session.coach), ''), k.coach);
  if length(who) > 60 then raise exception 'errors.invalidInput'; end if;
  insert into public.pt_sessions (gym_id, pack_id, member_id, coach, marked_by)
    values (k.gym_id, k.id, k.member_id, who, private.my_profile_id());
  update public.pt_packs set used = used + 1 where id = k.id returning * into k;
  perform private.queue_push(array[k.member_id], 'ptSession',
    jsonb_build_object('coach', who, 'left', k.sessions - k.used, 'path', '/member/me'));
  return k;
end $$;

-- Takes back the latest session of a pack, within a day of ticking it off.
create function public.undo_pt_session(session_id uuid)
returns public.pt_packs
language plpgsql security definer set search_path = '' as $$
declare
  s public.pt_sessions;
  k public.pt_packs;
begin
  select * into s from public.pt_sessions where id = undo_pt_session.session_id;
  if not found or not private.is_gym_staff(s.gym_id) then raise exception 'errors.notAllowed'; end if;
  select * into k from public.pt_packs where id = s.pack_id for update;
  if s.at < now() - interval '1 day'
     or exists (select 1 from public.pt_sessions x where x.pack_id = s.pack_id and x.at > s.at) then
    raise exception 'errors.ptUndoLate';
  end if;
  delete from public.pt_sessions where id = s.id;
  update public.pt_packs set used = used - 1 where id = k.id returning * into k;
  return k;
end $$;

-- ---------------------------------------------------------------- the owner's report
-- For one month: per coach, sessions taken, members trained, packs sold and their income; and how many
-- paid sessions are still owed on packs that can still be used.
create function public.pt_report(month date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  tz text;
  m_start date := date_trunc('month', pt_report.month)::date;
  m_end date := (date_trunc('month', pt_report.month) + interval '1 month')::date - 1;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  select timezone into tz from public.gyms where id = g;
  return jsonb_build_object(
    'coaches', coalesce((
      select jsonb_agg(x order by x.sessions desc, x.income desc, x.coach) from (
        select coalesce(s.coach, k.coach) as coach,
               coalesce(s.sessions, 0) as sessions, coalesce(s.members, 0) as members,
               coalesce(k.packs, 0) as packs, coalesce(k.income, 0) as income
        from (
          select coach, count(*)::integer as sessions, count(distinct member_id)::integer as members
          from public.pt_sessions
          where gym_id = g and (at at time zone tz)::date between m_start and m_end
          group by coach
        ) s
        full join (
          select coach, count(*)::integer as packs, sum(price)::integer as income
          from public.pt_packs
          where gym_id = g and (created_at at time zone tz)::date between m_start and m_end
          group by coach
        ) k on k.coach = s.coach
      ) x), '[]'::jsonb),
    'owed', (
      select coalesce(sum(sessions - used), 0)::integer from public.pt_packs
      where gym_id = g and used < sessions and (ends_on is null or ends_on >= private.gym_today(g))),
    'open', (
      select count(*)::integer from public.pt_packs
      where gym_id = g and used < sessions and (ends_on is null or ends_on >= private.gym_today(g)))
  );
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on function public.sell_pt_pack(uuid, uuid, public.payment_method, text, integer, text, text, boolean, uuid) from public, anon;
revoke execute on function public.use_pt_session(uuid, text) from public, anon;
revoke execute on function public.undo_pt_session(uuid) from public, anon;
revoke execute on function public.pt_report(date) from public, anon;
grant execute on function public.sell_pt_pack(uuid, uuid, public.payment_method, text, integer, text, text, boolean, uuid) to authenticated;
grant execute on function public.use_pt_session(uuid, text) to authenticated;
grant execute on function public.undo_pt_session(uuid) to authenticated;
grant execute on function public.pt_report(date) to authenticated;
