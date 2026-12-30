-- Who did what: a change log the owner reads, so money and free days cannot leak at the front desk
-- unseen. Triggers write it, so every path is covered (the app, the offline desk sending later, and
-- any function added later that writes the same tables):
--
--   payment        a membership, locker, training pack or family renewal was paid; flagged when the
--                  member paid less than the price, after any discount (not for comeback offers or
--                  families, which have their own prices)
--   owedPaid       money a member still owed was paid
--   saleUndone     a shop sale was undone (flagged)
--   ptUndone       a personal-training session was taken back (flagged)
--   pause, resume  a membership was paused (free days) or started again
--   memberEdited   a member's name or phone was changed (flagged for the phone: their login)
--   memberRemoved  a member was removed, with everything they had paid
--   passwordReset  a password was reset
--   expenseAdded, expenseChanged, expenseDeleted   (changed and deleted are flagged)
--   guestIn        a member's friend came for a free visit
--   cashClose      the cash was counted at the end of a shift (flagged when short)
--
-- Only what the owner and front desk do is logged, never members' own actions or the system's. Only
-- the front desk's actions are flagged (the owner needs no warning about their own). When the front
-- desk does something flagged, the owner gets a push (a short cash count already sends its
-- own). The front desk's note on a cash close is shown to whoever opens the drawer next.

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  branch_id uuid references public.branches on delete set null,
  actor_id uuid references public.profiles on delete set null,
  -- Kept as they were, so the log still reads right after a person is removed or renamed.
  actor_name text not null,
  actor_role public.app_role not null,
  kind text not null check (kind in ('payment', 'owedPaid', 'saleUndone', 'ptUndone', 'pause', 'resume', 'memberEdited',
    'memberRemoved', 'passwordReset', 'expenseAdded', 'expenseChanged', 'expenseDeleted', 'guestIn', 'cashClose')),
  member_id uuid references public.profiles on delete set null,
  member_name text not null default '',
  amount integer,
  detail jsonb not null default '{}',
  flagged boolean not null default false,
  -- When it happened (an offline desk's action keeps its own time) and when it reached the server.
  at timestamptz not null default clock_timestamp(),
  logged_at timestamptz not null default clock_timestamp()
);
create index activity_log_gym_at on public.activity_log (gym_id, at desc);
create index activity_log_actor on public.activity_log (actor_id);
create index activity_log_member on public.activity_log (member_id);

-- Only the owner reads it; nobody writes it but the triggers below.
alter table public.activity_log enable row level security;
create policy "activity: owner reads" on public.activity_log for select to authenticated
  using ((select private.is_gym_owner(gym_id)));
revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;

-- ---------------------------------------------------------------- writing it
/** Logs what the person signed in did in gym g; does nothing for members and for the system (no one signed in). */
create function private.log_activity(
  g uuid, b uuid, what text, member uuid, amount integer, detail jsonb, flagged boolean, happened timestamptz default null,
  member_name text default null
)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = private.my_profile_id();
  if not found or me.role = 'member' or me.gym_id <> g then return; end if;
  -- Nothing to log while the whole gym is being deleted.
  if not exists (select 1 from public.gyms where id = g) then return; end if;
  insert into public.activity_log (gym_id, branch_id, actor_id, actor_name, actor_role, kind, member_id, member_name, amount, detail, flagged, at)
    values (g, b, me.id, me.name, me.role, what, member,
            coalesce(log_activity.member_name, (select name from public.profiles where id = member), ''),
            log_activity.amount, coalesce(log_activity.detail, '{}'), coalesce(log_activity.flagged, false) and me.role = 'staff',
            coalesce(happened, clock_timestamp()));
  if flagged and me.role = 'staff' and what <> 'cashClose' then
    perform private.queue_push(
      array(select id from public.profiles where gym_id = g and role = 'owner'),
      'deskCheck',
      jsonb_build_object('name', me.name, 'what', case when what = 'payment' then 'lowPrice' else what end,
                         'path', '/owner/dashboard/activity'));
  end if;
end $$;
revoke execute on function private.log_activity(uuid, uuid, text, uuid, integer, jsonb, boolean, timestamptz, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- payments
create function private.log_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  list integer;
  low boolean := false;
begin
  if new.pays_off is not null then
    perform private.log_activity(new.gym_id, new.branch_id, 'owedPaid', new.member_id, new.amount,
      jsonb_build_object('method', new.method), false, new.paid_at);
    return null;
  end if;
  if coalesce(new.months, 0) > 0 then
    list := private.type_price(new.gym_id, new.membership_type_id, new.months);
  end if;
  if list is not null and new.family_id is null and not coalesce(new.comeback, false)
     and coalesce(new.locker_months, 0) = 0 and coalesce(new.pt_sessions, 0) = 0 then
    low := new.amount + coalesce(new.owed, 0) < list - coalesce(new.discount_off, 0);
  end if;
  perform private.log_activity(new.gym_id, new.branch_id, 'payment', new.member_id, new.amount,
    jsonb_strip_nulls(jsonb_build_object(
      'months', nullif(new.months, 0), 'method', new.method, 'owed', nullif(new.owed, 0), 'off', nullif(new.discount_off, 0),
      'comeback', nullif(new.comeback, false), 'family', case when new.family_id is not null then true end,
      'lockerMonths', nullif(new.locker_months, 0), 'ptSessions', nullif(new.pt_sessions, 0),
      'price', case when low then list end)),
    low, new.paid_at);
  return null;
end $$;
create trigger payments_log after insert on public.payments for each row execute function private.log_payment();

-- ---------------------------------------------------------------- the shop and training
create function private.log_sale_undone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_activity(old.gym_id, old.branch_id, 'saleUndone', null, old.total,
    jsonb_build_object('method', old.method, 'soldAt', old.sold_at), true);
  return null;
end $$;
create trigger sales_log_undo after delete on public.sales for each row execute function private.log_sale_undone();

create function private.log_pt_undone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Not when the member is being removed (their sessions go with them).
  if not exists (select 1 from public.profiles where id = old.member_id) then return null; end if;
  perform private.log_activity(old.gym_id, null, 'ptUndone', old.member_id, null,
    jsonb_build_object('coach', old.coach, 'took', old.at), true);
  return null;
end $$;
create trigger pt_sessions_log_undo after delete on public.pt_sessions for each row execute function private.log_pt_undone();

-- ---------------------------------------------------------------- free days
create function private.log_pause() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_activity(new.gym_id, null, 'pause', new.member_id, null,
      jsonb_build_object('days', new.days, 'reason', new.reason, 'ends', new.ends), false);
  elsif old.resumed_on is null and new.resumed_on is not null then
    perform private.log_activity(new.gym_id, null, 'resume', new.member_id, null,
      jsonb_build_object('days', new.ends - new.resumed_on + 1), false);
  end if;
  return null;
end $$;
create trigger pauses_log after insert or update of resumed_on on public.membership_pauses
  for each row execute function private.log_pause();

-- ---------------------------------------------------------------- members
create function private.log_member_edit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_activity(new.gym_id, null, 'memberEdited', new.id, null,
    jsonb_strip_nulls(jsonb_build_object(
      'oldName', case when old.name is distinct from new.name then old.name end,
      'newName', case when old.name is distinct from new.name then new.name end,
      'oldPhone', case when old.phone is distinct from new.phone then old.phone end,
      'newPhone', case when old.phone is distinct from new.phone then new.phone end)),
    old.phone is distinct from new.phone);
  return null;
end $$;
create trigger profiles_log_edit after update of name, phone on public.profiles
  for each row when (old.role = 'member' and (old.name is distinct from new.name or old.phone is distinct from new.phone))
  execute function private.log_member_edit();

-- Before the delete, while their payments are still there to count.
create function private.log_member_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  paid integer;
  n integer;
begin
  select coalesce(sum(amount), 0), count(*) into paid, n from public.payments where member_id = old.id;
  perform private.log_activity(old.gym_id, null, 'memberRemoved', null, paid,
    jsonb_build_object('phone', old.phone, 'payments', n, 'ends', old.membership_end), false, null, old.name);
  return old;
end $$;
create trigger profiles_log_removed before delete on public.profiles
  for each row when (old.role = 'member') execute function private.log_member_removed();

create function private.log_password_reset() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = new.profile_id;
  if found then
    perform private.log_activity(p.gym_id, null, 'passwordReset', p.id, null, jsonb_build_object('role', p.role), false);
  end if;
  return null;
end $$;
create trigger password_resets_log after insert or update of temp_hash on private.password_resets
  for each row execute function private.log_password_reset();

-- ---------------------------------------------------------------- expenses
-- Monthly costs the gym adds by itself are not anyone's doing, so they are left out.
create function private.log_expense() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.recurring_id is null then
      perform private.log_activity(new.gym_id, new.branch_id, 'expenseAdded', null, new.amount,
        jsonb_strip_nulls(jsonb_build_object('category', new.category, 'note', nullif(new.note, ''), 'day', new.spent_on,
          'drawer', case when new.cash_close_id is not null then true end)), false);
    end if;
  elsif tg_op = 'UPDATE' then
    if old.amount is distinct from new.amount or old.category is distinct from new.category or old.spent_on is distinct from new.spent_on then
      perform private.log_activity(new.gym_id, new.branch_id, 'expenseChanged', null, new.amount,
        jsonb_strip_nulls(jsonb_build_object('category', new.category, 'note', nullif(new.note, ''), 'day', new.spent_on,
          'oldAmount', case when old.amount <> new.amount then old.amount end,
          'oldCategory', case when old.category <> new.category then old.category end,
          'oldDay', case when old.spent_on <> new.spent_on then old.spent_on end)), true);
    end if;
  else
    perform private.log_activity(old.gym_id, old.branch_id, 'expenseDeleted', null, old.amount,
      jsonb_strip_nulls(jsonb_build_object('category', old.category, 'note', nullif(old.note, ''), 'day', old.spent_on)), true);
  end if;
  return null;
end $$;
create trigger expenses_log after insert or update or delete on public.expenses
  for each row execute function private.log_expense();

-- ---------------------------------------------------------------- guests and the cash
create function private.log_guest_in() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_activity(new.gym_id, new.branch_id, 'guestIn', new.member_id, null,
    jsonb_build_object('guest', new.name, 'phone', new.phone), false, new.used_at);
  return null;
end $$;
create trigger guest_passes_log after update of used_at on public.guest_passes
  for each row when (old.used_at is null and new.used_at is not null) execute function private.log_guest_in();

create function private.log_cash_close() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_activity(new.gym_id, new.branch_id, 'cashClose', null, new.counted,
    jsonb_build_object('expected', new.expected, 'difference', new.difference, 'taken', new.taken, 'closeId', new.id),
    new.difference < 0, new.closed_at);
  return null;
end $$;
create trigger cash_closes_log after insert on public.cash_closes for each row execute function private.log_cash_close();

-- ---------------------------------------------------------------- the handover note
-- What the last shift wrote when they closed the cash, for whoever opens the drawer next.
create or replace function public.cash_drawer(at_branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  b uuid;
  s record;
  cash integer;
  n integer;
  shop integer;
  m integer;
  note text;
begin
  if g is null or not private.is_gym_staff(g) then raise exception 'errors.notAllowed'; end if;
  b := coalesce(at_branch, private.first_branch(g));
  if not exists (select 1 from public.branches where id = b and gym_id = g) then raise exception 'errors.invalidInput'; end if;
  select * into s from private.cash_since(g, b);
  select nullif(c.note, '') into note from public.cash_closes c where c.branch_id = b order by c.closed_at desc limit 1;
  if not private.is_gym_owner(g) then
    return jsonb_build_object('branch_id', b, 'since', s.opened_at, 'closed_before', s.closed_by is not null,
      'last_by', (select name from public.profiles where id = s.closed_by), 'last_note', note);
  end if;
  select coalesce(sum(amount), 0), count(*) into cash, n from public.payments
  where branch_id = b and method = 'cash' and cash_close_id is null and paid_at >= s.floor_at;
  select coalesce(sum(total), 0), count(*) into shop, m from public.sales
  where branch_id = b and method = 'cash' and cash_close_id is null and sold_at >= s.floor_at;
  return jsonb_build_object('branch_id', b, 'since', s.opened_at, 'closed_before', s.closed_by is not null,
    'last_by', (select name from public.profiles where id = s.closed_by), 'last_note', note,
    'opening', s.opening, 'cash_in', cash, 'payments', n, 'shop_in', shop, 'sales', m);
end $$;
