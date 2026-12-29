-- Notifications inbox: everything sent to a person stays on a Notifications page, also when they have
-- no phone registered for push or the push was dismissed.
--
-- 1. private.queue_push now also saves each message in public.notifications for every person with a
--    Gymo login (pushes still go only to people with a registered phone). The app turns a row's kind
--    and details into words with the same code as the push sender (supabase/functions/push/messages.ts).
-- 2. The gym owner's announcements can go to everyone, only members or only the front desk.
-- 3. The Gymo team sends messages from the admin app: to gym teams (owners and front desk), to
--    members or to everyone, in every gym or in one gym (public.platform_messages keeps what was sent).
--
-- Messages from the Gymo platform are marked 'gymo'; everything else comes from the person's gym.
-- Read notifications older than 180 days, and any older than a year, are removed every night.

-- ---------------------------------------------------------------- the inbox
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles on delete cascade,
  kind text not null check (length(kind) between 1 and 40),
  data jsonb not null default '{}',
  sender text not null default 'gym' check (sender in ('gym', 'gymo')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_profile on public.notifications (profile_id, created_at desc);

-- People read their own notifications; only the functions below write them.
alter table public.notifications enable row level security;
create policy "notification: own reads" on public.notifications for select to authenticated
  using (profile_id = (select private.my_profile_id()));

alter publication supabase_realtime add table public.notifications;

/** Kinds sent by the Gymo platform rather than by the gym. */
create function private.notification_sender(kind text) returns text
language sql immutable set search_path = '' as $$
  select case when kind in ('gymoMessage', 'planEnds', 'planLocks') then 'gymo' else 'gym' end
$$;

/** Saves the message in each person's inbox, and queues a push for each who has a registered phone. */
create or replace function private.queue_push(people uuid[], kind text, data jsonb)
returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (profile_id, kind, data, sender)
  select p.id, queue_push.kind, queue_push.data, private.notification_sender(queue_push.kind)
  from public.profiles p
  where p.id = any (queue_push.people) and p.auth_user_id is not null;

  insert into private.push_queue (profile_id, kind, data)
  select distinct d.profile_id, queue_push.kind, queue_push.data
  from public.push_devices d
  where d.profile_id = any (queue_push.people);
$$;
revoke execute on function private.queue_push(uuid[], text, jsonb) from public, anon, authenticated;

/** Marks these notifications read, or all of them when `ids` is null. Returns how many changed. */
create function public.mark_notifications_read(ids uuid[] default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_profile_id();
  n integer;
begin
  if me is null then raise exception 'errors.notAllowed'; end if;
  update public.notifications set read_at = now()
  where profile_id = me and read_at is null and (mark_notifications_read.ids is null or id = any (mark_notifications_read.ids));
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

create function private.clean_old_notifications() returns void
language sql security definer set search_path = '' as $$
  delete from public.notifications
  where (read_at is not null and created_at < now() - interval '180 days') or created_at < now() - interval '1 year'
$$;
revoke execute on function private.clean_old_notifications() from public, anon, authenticated;
select cron.schedule('gymo-old-notifications', '45 0 * * *', 'select private.clean_old_notifications()');

-- ---------------------------------------------------------------- the owner's announcements
alter table public.announcements add column audience text not null default 'everyone'
  check (audience in ('everyone', 'members', 'staff'));

-- Members see announcements for everyone and for members; the front desk those for everyone and for
-- staff; the owner sees them all.
drop policy "announcement: gym reads" on public.announcements;
create policy "announcement: gym reads" on public.announcements for select to authenticated
  using (gym_id = (select private.my_gym_id()) and (
    audience = 'everyone'
    or (select private.is_gym_owner(gym_id))
    or (audience = 'staff') = (select private.is_gym_staff(gym_id))
  ));

-- A new announcement: the people it is for, except whoever posted it. The inbox shows its text too.
create or replace function private.push_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p record;
begin
  for p in
    select id, role from public.profiles
    where gym_id = new.gym_id and auth_user_id is not null and id is distinct from private.my_profile_id()
      and (new.audience = 'everyone' or (new.audience = 'members') = (role = 'member'))
  loop
    perform private.queue_push(array[p.id], 'announcement',
      jsonb_build_object('title', new.title, 'body', left(new.body, 500), 'announcement_id', new.id,
        'path', private.push_path(p.role, '/member/today', '/owner/more')));
  end loop;
  return null;
end $$;

-- ---------------------------------------------------------------- the Gymo platform's messages
create table public.platform_messages (
  id uuid primary key default gen_random_uuid(),
  audience text not null check (audience in ('teams', 'members', 'everyone')),
  -- One gym, or null for every gym.
  gym_id uuid references public.gyms on delete set null,
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null default '' check (length(body) <= 1000),
  recipients integer not null default 0,
  sent_by uuid references auth.users on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index platform_messages_created on public.platform_messages (created_at desc);
-- Only the admin functions below read and write it.
alter table public.platform_messages enable row level security;

/**
 * Sends a message from Gymo to gym teams (owners and front desk), members or everyone, in one gym or
 * in all of them. Returns how many people it went to (people with a Gymo login).
 */
create function public.admin_send_message(audience text, gym uuid, title text, body text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  t text := trim(coalesce(admin_send_message.title, ''));
  b text := trim(coalesce(admin_send_message.body, ''));
  teams uuid[];
  members uuid[];
begin
  perform private.require_gymo_admin();
  if admin_send_message.audience is null or admin_send_message.audience not in ('teams', 'members', 'everyone')
     or length(t) not between 1 and 120 or length(b) > 1000 then
    raise exception 'errors.invalidInput';
  end if;
  if admin_send_message.gym is not null and not exists (select 1 from public.gyms where id = admin_send_message.gym) then
    raise exception 'errors.notFound';
  end if;
  select coalesce(array_agg(p.id) filter (where p.role <> 'member' and admin_send_message.audience <> 'members'), '{}'),
         coalesce(array_agg(p.id) filter (where p.role = 'member' and admin_send_message.audience <> 'teams'), '{}')
    into teams, members
  from public.profiles p
  where p.auth_user_id is not null and (admin_send_message.gym is null or p.gym_id = admin_send_message.gym);

  perform private.queue_push(teams, 'gymoMessage', jsonb_build_object('title', t, 'body', b, 'path', '/owner/notifications'));
  perform private.queue_push(members, 'gymoMessage', jsonb_build_object('title', t, 'body', b, 'path', '/member/notifications'));
  insert into public.platform_messages (audience, gym_id, title, body, recipients)
    values (admin_send_message.audience, admin_send_message.gym, t, b, cardinality(teams) + cardinality(members));
  return cardinality(teams) + cardinality(members);
end $$;

/** What the Gymo team sent, newest first. */
create function public.admin_messages()
returns table (id uuid, audience text, gym_id uuid, gym_name text, title text, body text, recipients integer, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_gymo_admin();
  return query
    select m.id, m.audience, m.gym_id, g.name, m.title, m.body, m.recipients, m.created_at
    from public.platform_messages m left join public.gyms g on g.id = m.gym_id
    order by m.created_at desc
    limit 200;
end $$;

revoke execute on function public.admin_send_message(text, uuid, text, text) from public, anon;
revoke execute on function public.admin_messages() from public, anon;
grant execute on function public.admin_send_message(text, uuid, text, text) to authenticated;
grant execute on function public.admin_messages() to authenticated;
