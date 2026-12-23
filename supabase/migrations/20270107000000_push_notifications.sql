-- Push notifications on the phone apps.
--
-- 1. Each phone that allows notifications registers its token (public.push_devices), with the
--    language its person uses, so a message arrives in that language.
-- 2. Things worth a notification put a row in private.push_queue: a new announcement, a comment on
--    your post, a renewed membership, a member joining, and the 9:00 reminders (membership ending,
--    the front desk's list, the Gymo plan's end).
-- 3. Every minute, if the queue has rows, pg_cron asks the "push" Edge Function to send them through
--    Firebase Cloud Messaging (supabase/functions/push). The function turns each row into words.
--
-- Rows are only queued for people with a registered phone. A row is sent at most once: if Firebase
-- can't be reached, that notification is skipped, never repeated.

-- pg_net calls the Edge Function; pg_cron runs the jobs at the end of this file.
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------- devices
create table public.push_devices (
  token text primary key check (length(token) between 20 and 4096),
  profile_id uuid not null references public.profiles on delete cascade,
  platform text not null check (platform in ('android', 'ios')),
  lang text not null default 'en' check (lang in ('en', 'my')),
  updated_at timestamptz not null default now()
);
create index push_devices_profile on public.push_devices (profile_id);

-- Nobody reads or writes the table directly: only through the two functions below.
alter table public.push_devices enable row level security;

/** This phone's token now belongs to the signed-in person. A phone passed to someone else moves with it. */
create function public.register_push_device(token text, platform text, lang text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_profile_id();
begin
  if me is null then raise exception 'errors.notAllowed'; end if;
  if register_push_device.token is null or length(register_push_device.token) not between 20 and 4096
     or register_push_device.platform not in ('android', 'ios')
     or register_push_device.lang not in ('en', 'my') then
    raise exception 'errors.invalidInput';
  end if;
  insert into public.push_devices (token, profile_id, platform, lang)
    values (register_push_device.token, me, register_push_device.platform, register_push_device.lang)
  on conflict on constraint push_devices_pkey do update
    set profile_id = excluded.profile_id, platform = excluded.platform, lang = excluded.lang, updated_at = now();
end $$;

/** Stops notifications to this phone: when turning them off and when logging out. */
create function public.unregister_push_device(token text)
returns void
language sql security definer set search_path = '' as $$
  delete from public.push_devices
  where push_devices.token = unregister_push_device.token and profile_id = private.my_profile_id()
$$;

revoke execute on function public.register_push_device(text, text, text) from public, anon;
revoke execute on function public.unregister_push_device(text) from public, anon;
grant execute on function public.register_push_device(text, text, text) to authenticated;
grant execute on function public.unregister_push_device(text) to authenticated;

-- ---------------------------------------------------------------- the queue
create table private.push_queue (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles on delete cascade,
  -- Which message: the Edge Function has the words for each kind, in English and Burmese.
  kind text not null,
  -- The details the words need (names, dates, counts) and `path`, the screen a tap opens.
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index push_queue_profile on private.push_queue (profile_id);

/** Queues one message for each of these people who has a registered phone. */
create function private.queue_push(people uuid[], kind text, data jsonb)
returns void
language sql security definer set search_path = '' as $$
  insert into private.push_queue (profile_id, kind, data)
  select distinct d.profile_id, queue_push.kind, queue_push.data
  from public.push_devices d
  where d.profile_id = any (queue_push.people)
$$;

/** The screen a tap opens, which differs for members and for the owner and front desk. */
create function private.push_path(role public.app_role, member_path text, desk_path text)
returns text
language sql immutable set search_path = '' as $$
  select case when role = 'member' then member_path else desk_path end
$$;

-- The sender (the Edge Function, with the service key) takes rows and forgets dead tokens.
/** Takes up to `max_rows` queued rows off the queue, one row per phone, with each phone's token and language. */
create function public.push_take(max_rows integer default 500)
returns table (kind text, data jsonb, token text, platform text, lang text)
language sql security definer set search_path = '' as $$
  with taken as (
    delete from private.push_queue
    where id in (select id from private.push_queue order by id limit push_take.max_rows for update skip locked)
    returning profile_id, push_queue.kind, push_queue.data
  )
  select t.kind, t.data, d.token, d.platform, d.lang
  from taken t join public.push_devices d on d.profile_id = t.profile_id
$$;

/** Firebase says these tokens no longer work (the app was removed, or its data cleared). */
create function public.push_forget(tokens text[])
returns void
language sql security definer set search_path = '' as $$
  delete from public.push_devices where token = any (push_forget.tokens)
$$;

revoke execute on function public.push_take(integer) from public, anon, authenticated;
revoke execute on function public.push_forget(text[]) from public, anon, authenticated;
grant execute on function public.push_take(integer) to service_role;
grant execute on function public.push_forget(text[]) to service_role;
revoke execute on function private.queue_push(uuid[], text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------- what happens in the gym
-- A new announcement: everyone in the gym except whoever posted it.
create function private.push_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p record;
begin
  for p in
    select id, role from public.profiles
    where gym_id = new.gym_id and auth_user_id is not null and id is distinct from private.my_profile_id()
  loop
    perform private.queue_push(array[p.id], 'announcement',
      jsonb_build_object('title', new.title, 'path', private.push_path(p.role, '/member/today', '/owner/more')));
  end loop;
  return null;
end $$;
create trigger announcements_push after insert on public.announcements
  for each row execute function private.push_announcement();

-- A comment on your post, by someone else.
create function private.push_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  author public.profiles;
  commenter text;
begin
  select a.* into author from public.posts po join public.profiles a on a.id = po.author_id where po.id = new.post_id;
  if author.id is null or author.id = new.author_id then return null; end if;
  select name into commenter from public.profiles where id = new.author_id;
  perform private.queue_push(array[author.id], 'comment',
    jsonb_build_object('name', commenter, 'path', private.push_path(author.role, '/member/community', '/owner/community')));
  return null;
end $$;
create trigger comments_push after insert on public.comments
  for each row execute function private.push_comment();

-- A recorded payment: the member hears that the membership now runs until its new last day.
-- (renew_membership() moves the end date before it adds the payment. Pausing moves it too, but adds
-- no payment, so a pause sends nothing.)
create function private.push_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  last_day date;
begin
  select (p.membership_end at time zone g.timezone)::date into last_day
  from public.profiles p join public.gyms g on g.id = p.gym_id
  where p.id = new.member_id and p.membership_end is not null;
  if last_day is not null then
    perform private.queue_push(array[new.member_id], 'renewed', jsonb_build_object('date', last_day, 'path', '/member/me'));
  end if;
  return null;
end $$;
create trigger payments_push after insert on public.payments
  for each row execute function private.push_payment();

-- A member joining with the gym code (a new profile with an account, or an added member linking
-- theirs): the owner and the front desk hear about it.
create function private.push_member_joined() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'member' and new.auth_user_id is not null and (tg_op = 'INSERT' or old.auth_user_id is null) then
    perform private.queue_push(
      array(select id from public.profiles where gym_id = new.gym_id and role in ('owner', 'staff')),
      'memberJoined', jsonb_build_object('name', new.name, 'path', '/owner/members/' || new.id));
  end if;
  return null;
end $$;
create trigger profiles_push after insert or update of auth_user_id on public.profiles
  for each row execute function private.push_member_joined();

revoke execute on function private.push_announcement() from public, anon, authenticated;
revoke execute on function private.push_comment() from public, anon, authenticated;
revoke execute on function private.push_payment() from public, anon, authenticated;
revoke execute on function private.push_member_joined() from public, anon, authenticated;

-- ---------------------------------------------------------------- 9:00 reminders
-- Dates are in each gym's calendar. A membership lasts through its last day (as everywhere else).
create function private.queue_daily_pushes()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  g record;
  today date;
  m record;
  ending integer;
  ended integer;
begin
  for g in select id, timezone, paid_until from public.gyms where exists (
    select 1 from public.push_devices d join public.profiles p on p.id = d.profile_id where p.gym_id = gyms.id)
  loop
    today := (now() at time zone g.timezone)::date;

    -- Members: three days before the last day, on the last day, and the day after.
    for m in
      select id, (membership_end at time zone g.timezone)::date as last_day
      from public.profiles
      where gym_id = g.id and role = 'member' and auth_user_id is not null and membership_end is not null
        and (paused_until is null or paused_until < today)
        and (membership_end at time zone g.timezone)::date in (today + 3, today, today - 1)
    loop
      perform private.queue_push(array[m.id],
        case m.last_day when today + 3 then 'endsSoon' when today then 'endsToday' else 'ended' end,
        jsonb_build_object('date', m.last_day, 'path', '/member/me'));
    end loop;

    -- The owner and the front desk: who ends this week and who ended yesterday, when there is anyone.
    select count(*) filter (where d between today and today + 6), count(*) filter (where d = today - 1)
      into ending, ended
    from (
      select (membership_end at time zone g.timezone)::date as d from public.profiles
      where gym_id = g.id and role = 'member' and membership_end is not null
        and (paused_until is null or paused_until < today)
    ) s;
    if ending + ended > 0 then
      perform private.queue_push(
        array(select id from public.profiles where gym_id = g.id and role in ('owner', 'staff')),
        'deskSummary', jsonb_build_object('ending', ending, 'ended', ended, 'path', '/owner/members'));
    end if;

    -- The owner: the Gymo plan ends in three days, or the gym becomes read-only tomorrow.
    if (g.paid_until at time zone g.timezone)::date = today + 3 then
      perform private.queue_push(array(select id from public.profiles where gym_id = g.id and role = 'owner'),
        'planEnds', jsonb_build_object('date', (g.paid_until at time zone g.timezone)::date, 'path', '/owner/more/subscription'));
    elsif ((g.paid_until + interval '7 days') at time zone g.timezone)::date = today + 1 then
      perform private.queue_push(array(select id from public.profiles where gym_id = g.id and role = 'owner'),
        'planLocks', jsonb_build_object('path', '/owner/more/subscription'));
    end if;
  end loop;
end $$;
revoke execute on function private.queue_daily_pushes() from public, anon, authenticated;

-- ---------------------------------------------------------------- sending
-- The Edge Function's address and a shared secret live in Vault, set once per project
-- (docs/PRODUCTION.md, "Push notifications"):
--   select vault.create_secret('https://<project>.supabase.co/functions/v1/push', 'push_url');
--   select vault.create_secret('<a long random string>', 'push_secret');
-- Without them nothing is sent, and the queue is emptied of rows older than a day.
create function private.send_queued_pushes()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  url text;
  secret text;
begin
  delete from private.push_queue where created_at < now() - interval '1 day';
  if not exists (select 1 from private.push_queue) then return; end if;
  select decrypted_secret into url from vault.decrypted_secrets where name = 'push_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_secret';
  if url is null or secret is null then return; end if;
  perform net.http_post(
    url := url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end $$;
revoke execute on function private.send_queued_pushes() from public, anon, authenticated;

-- 9:00 in Myanmar is 2:30 UTC. Every gym is in Myanmar for now (gyms.timezone).
select cron.schedule('gymo-push-daily', '30 2 * * *', 'select private.queue_daily_pushes()');
select cron.schedule('gymo-push-send', '* * * * *', 'select private.send_queued_pushes()');
