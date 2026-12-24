-- The front desk keeps working without internet. Check-ins, renewals and training sessions done offline
-- are kept on the phone and sent when the connection is back, so the server now takes:
--   request_id   the phone's own id for the action. Sending it again (the reply was lost, or the phone
--                tried twice) returns what was already recorded instead of checking in or charging twice.
--   happened_at  when it really happened at the desk, so the check-in, payment or session has the right
--                time and day. Up to 3 days back: older saved actions must be entered again.
-- Marking class attendance needs neither: marking the same thing twice changes nothing.

alter table public.check_ins add column request_id uuid unique;
alter table public.payments add column request_id uuid unique;
alter table public.pt_sessions add column request_id uuid unique;

-- When a front-desk action happened: now, or a saved time from the last 3 days (a few minutes ahead is
-- allowed for phone clocks that run fast).
create function private.desk_time(happened_at timestamptz) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin
  if happened_at is null then return now(); end if;
  if happened_at < now() - interval '3 days' then raise exception 'errors.offlineTooOld'; end if;
  if happened_at > now() + interval '10 minutes' then raise exception 'errors.invalidInput'; end if;
  return least(happened_at, now());
end $$;
revoke execute on function private.desk_time(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------- check-in at the desk
drop function public.owner_check_in(uuid, uuid);
create function public.owner_check_in(member_id uuid, at_branch uuid default null, request_id uuid default null, happened_at timestamptz default null)
returns public.check_ins
language plpgsql security definer set search_path = '' as $$
declare
  ci public.check_ins;
  p public.profiles;
  t timestamptz;
  tz text;
  refusal text;
begin
  if owner_check_in.request_id is not null then
    select * into ci from public.check_ins c where c.request_id = owner_check_in.request_id;
    if found then
      if not private.is_gym_staff(ci.gym_id) then raise exception 'errors.notAllowed'; end if;
      return ci;
    end if;
  end if;
  p := private.front_desk_member(owner_check_in.member_id);
  t := private.desk_time(happened_at);
  refusal := private.training_refusal(p);
  if refusal is not null then raise exception using message = refusal; end if;
  select timezone into tz from public.gyms where id = p.gym_id;
  if exists (
    select 1 from public.check_ins c
    where c.member_id = p.id and (c.at at time zone tz)::date = (t at time zone tz)::date
  ) then
    raise exception 'errors.alreadyCheckedIn';
  end if;
  insert into public.check_ins (gym_id, member_id, at, branch_id, request_id)
    values (p.gym_id, p.id, t, at_branch, owner_check_in.request_id)
  returning * into ci;
  return ci;
end $$;
revoke execute on function public.owner_check_in(uuid, uuid, uuid, timestamptz) from public, anon;
grant execute on function public.owner_check_in(uuid, uuid, uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------- renewing at the desk
drop function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid);
create function public.renew_membership(
  member_id uuid, months integer, amount integer, method public.payment_method, proof text default null,
  transaction_no text default null, allow_repeat boolean default false, at_branch uuid default null,
  request_id uuid default null, happened_at timestamptz default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  done public.payments;
  t timestamptz;
  no text := case when renew_membership.method <> 'cash' then private.clean_transaction_no(renew_membership.transaction_no) end;
begin
  if renew_membership.request_id is not null then
    select * into done from public.payments x where x.request_id = renew_membership.request_id;
    if found then
      return private.front_desk_member(done.member_id);
    end if;
  end if;
  p := private.front_desk_member(renew_membership.member_id);
  t := private.desk_time(happened_at);
  if renew_membership.months is null or renew_membership.months not between 1 and 36
     or renew_membership.amount is null or renew_membership.amount < 0 then
    raise exception 'errors.invalidInput';
  end if;
  if proof is not null then perform private.check_proof(proof); end if;
  if not coalesce(allow_repeat, false) and exists (
    select 1 from public.payments x
    where x.gym_id = p.gym_id and x.method = renew_membership.method and x.transaction_no = no
  ) then
    raise exception 'errors.transactionUsed';
  end if;
  -- From the current last day if it is still ahead of when they paid, else from when they paid.
  update public.profiles
     set membership_end = greatest(coalesce(p.membership_end, t), t) + make_interval(months => renew_membership.months)
   where id = p.id
  returning * into p;
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path, transaction_no, branch_id, paid_at, request_id)
    values (p.gym_id, p.id, renew_membership.amount, renew_membership.method, renew_membership.months, proof, no, at_branch, t,
            renew_membership.request_id);
  return p;
end $$;
revoke execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz) from public, anon;
grant execute on function public.renew_membership(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------- training sessions
drop function public.use_pt_session(uuid, text);
create function public.use_pt_session(pack uuid, coach text default null, request_id uuid default null, happened_at timestamptz default null)
returns public.pt_packs
language plpgsql security definer set search_path = '' as $$
declare
  k public.pt_packs;
  s public.pt_sessions;
  who text;
  t timestamptz;
begin
  select * into k from public.pt_packs where id = use_pt_session.pack for update;
  if not found or not private.is_gym_staff(k.gym_id) then raise exception 'errors.notAllowed'; end if;
  if use_pt_session.request_id is not null then
    select * into s from public.pt_sessions x where x.request_id = use_pt_session.request_id;
    if found then return k; end if;
  end if;
  -- Sessions keep the clock time (as before), so two in one transaction stay in order for undo.
  t := case when happened_at is null then clock_timestamp() else private.desk_time(happened_at) end;
  if k.used >= k.sessions then raise exception 'errors.ptUsedUp'; end if;
  if k.ends_on < (t at time zone (select timezone from public.gyms where id = k.gym_id))::date then raise exception 'errors.ptExpired'; end if;
  who := coalesce(nullif(trim(use_pt_session.coach), ''), k.coach);
  if length(who) > 60 then raise exception 'errors.invalidInput'; end if;
  insert into public.pt_sessions (gym_id, pack_id, member_id, coach, at, marked_by, request_id)
    values (k.gym_id, k.id, k.member_id, who, t, private.my_profile_id(), use_pt_session.request_id);
  update public.pt_packs set used = used + 1 where id = k.id returning * into k;
  perform private.queue_push(array[k.member_id], 'ptSession',
    jsonb_build_object('coach', who, 'left', k.sessions - k.used, 'path', '/member/me'));
  return k;
end $$;
revoke execute on function public.use_pt_session(uuid, text, uuid, timestamptz) from public, anon;
grant execute on function public.use_pt_session(uuid, text, uuid, timestamptz) to authenticated;
