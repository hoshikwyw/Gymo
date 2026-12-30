-- Free guest visits: each month a member in good standing may invite a few friends for a free visit (the
-- owner sets how many; 0 turns it off). The member writes the friend's name and phone; the pass is
-- good for a week. The front desk lets the friend in, which uses the pass, tells the member, and saves
-- the friend as an enquiry so someone calls them about joining.

alter table public.gyms add column guest_passes integer not null default 0 check (guest_passes between 0 and 10);

create table public.guest_passes (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  name text not null check (length(name) between 1 and 60),
  phone text not null check (length(phone) <= 30),
  phone_key text generated always as (private.phone_key(phone)) stored,
  -- The last day the friend can come, in the gym's calendar.
  expires_on date not null,
  used_at timestamptz,
  used_by uuid references public.profiles on delete set null,
  branch_id uuid references public.branches on delete set null,
  lead_id uuid references public.leads on delete set null,
  created_at timestamptz not null default now()
);
create index guest_passes_gym on public.guest_passes (gym_id, created_at desc);
create index guest_passes_member on public.guest_passes (member_id, created_at desc);

alter table public.guest_passes enable row level security;
create policy "guest pass: own or staff" on public.guest_passes for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_staff(gym_id)));
-- Written only by the functions below.
revoke insert, update, delete on public.guest_passes from authenticated, anon;
create trigger guest_passes_locked before insert or update on public.guest_passes
  for each row execute function private.block_locked_gym('gym_id');

-- The friend who came, on their enquiry: the app shows "Guest of Ma Thiri".
alter table public.leads add column guest_of uuid references public.profiles on delete set null;

/** Passes a member has used up this month: those used, and those still open. Expired ones are free again. */
create function private.guest_passes_taken(m uuid, g uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.guest_passes x, public.gyms y
  where x.member_id = m and y.id = g and x.gym_id = g
    and date_trunc('month', x.created_at at time zone y.timezone) = date_trunc('month', now() at time zone y.timezone)
    and (x.used_at is not null or x.expires_on >= private.gym_today(g))
$$;

/** The owner sets how many friends each member may bring a month (0 to 10; 0 turns it off). */
create function public.set_guest_passes(per_month integer)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if per_month is null or per_month not between 0 and 10 then raise exception 'errors.invalidInput'; end if;
  update public.gyms set guest_passes = per_month where id = g.id returning * into g;
  return g;
end $$;

/** A member invites a friend: a pass for the next 7 days, if they have one left this month. */
create function public.invite_guest(name text, phone text)
returns public.guest_passes
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  g public.gyms;
  why text;
  x public.guest_passes;
begin
  select * into me from public.profiles where auth_user_id = auth.uid();
  if not found or me.role <> 'member' then raise exception 'errors.notAllowed'; end if;
  select * into g from public.gyms where id = me.gym_id;
  if g.guest_passes = 0 then raise exception 'errors.noGuestPasses'; end if;
  why := private.training_refusal(me);
  if why is not null then raise exception '%', why; end if;
  if invite_guest.name is null or length(trim(invite_guest.name)) not between 1 and 60
     or invite_guest.phone is null or length(invite_guest.phone) > 30 then
    raise exception 'errors.invalidInput';
  end if;
  if private.phone_key(invite_guest.phone) !~ '^959\d{7,9}$' then raise exception 'errors.phoneInvalid'; end if;
  if exists (select 1 from public.profiles where gym_id = g.id and role = 'member' and phone_key = private.phone_key(invite_guest.phone)) then
    raise exception 'errors.guestIsMember';
  end if;
  if exists (select 1 from public.guest_passes where gym_id = g.id and used_at is not null and phone_key = private.phone_key(invite_guest.phone)) then
    raise exception 'errors.guestCameBefore';
  end if;
  -- One at a time per member, so two taps cannot both take the last pass.
  perform 1 from public.profiles where id = me.id for update;
  if private.guest_passes_taken(me.id, g.id) >= g.guest_passes then raise exception 'errors.noGuestPassesLeft'; end if;
  insert into public.guest_passes (gym_id, member_id, name, phone, expires_on)
    values (g.id, me.id, trim(invite_guest.name), trim(invite_guest.phone), private.gym_today(g.id) + 6)
    returning * into x;
  return x;
end $$;

/** A member takes back an invitation the friend has not used: the pass is free again. */
create function public.cancel_guest(pass_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.guest_passes
    where id = pass_id and member_id = private.my_profile_id() and used_at is null;
  if not found then raise exception 'errors.notAllowed'; end if;
  return pass_id;
end $$;

/**
 * The front desk lets the friend in: the pass is used, the member is told, and the friend is saved as
 * an enquiry (or their open enquiry is linked) for a call tomorrow.
 */
create function public.use_guest(pass_id uuid, at_branch uuid default null)
returns public.guest_passes
language plpgsql security definer set search_path = '' as $$
declare
  x public.guest_passes;
  me public.profiles;
  host public.profiles;
  b uuid;
  l uuid;
begin
  select * into x from public.guest_passes where id = pass_id for update;
  if not found or not private.is_gym_staff(x.gym_id) then raise exception 'errors.notAllowed'; end if;
  if x.used_at is not null then raise exception 'errors.guestPassUsed'; end if;
  if x.expires_on < private.gym_today(x.gym_id) then raise exception 'errors.guestPassExpired'; end if;
  select * into me from public.profiles where auth_user_id = auth.uid();
  select * into host from public.profiles where id = x.member_id;
  b := coalesce(at_branch, case when me.role = 'staff' then me.branch_id end, host.branch_id, private.first_branch(x.gym_id));
  if b is not null and not exists (select 1 from public.branches where id = b and gym_id = x.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  select id into l from public.leads
    where gym_id = x.gym_id and phone_key = x.phone_key and status in ('new', 'contacted')
    order by created_at desc limit 1;
  if l is null then
    insert into public.leads (gym_id, branch_id, name, phone, source, follow_up, created_by, guest_of)
      values (x.gym_id, b, x.name, x.phone, 'friend', private.gym_today(x.gym_id) + 1, me.id, x.member_id)
      returning id into l;
  else
    update public.leads set guest_of = coalesce(guest_of, x.member_id) where id = l;
  end if;
  update public.guest_passes set used_at = now(), used_by = me.id, branch_id = b, lead_id = l
    where id = x.id returning * into x;
  perform private.queue_push(array[x.member_id], 'guestCame', jsonb_build_object('name', x.name, 'path', '/member/today'));
  return x;
end $$;

revoke execute on function private.guest_passes_taken(uuid, uuid) from public, anon;
revoke execute on function public.set_guest_passes(integer) from public, anon;
revoke execute on function public.invite_guest(text, text) from public, anon;
revoke execute on function public.cancel_guest(uuid) from public, anon;
revoke execute on function public.use_guest(uuid, uuid) from public, anon;
grant execute on function public.set_guest_passes(integer) to authenticated;
grant execute on function public.invite_guest(text, text) to authenticated;
grant execute on function public.cancel_guest(uuid) to authenticated;
grant execute on function public.use_guest(uuid, uuid) to authenticated;
