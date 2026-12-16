-- Renewal reminders: the owner or front desk sends a member a ready-made SMS or Viber message,
-- and the app records it so nobody chases the same person twice. The message itself is sent
-- from the phone's own SMS or Viber app; only the fact that it was sent is stored.
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  sent_by uuid references public.profiles on delete set null,
  channel text not null check (channel in ('sms', 'viber')),
  created_at timestamptz not null default now()
);
create index reminders_gym_created on public.reminders (gym_id, created_at desc);
create index reminders_member on public.reminders (member_id);
create index reminders_sent_by on public.reminders (sent_by);

alter table public.reminders enable row level security;
-- Owner and front desk read; members never see the follow-up list. Written only by log_reminder().
create policy "reminder: staff read" on public.reminders for select to authenticated
  using ((select private.is_gym_staff(gym_id)));

create function public.log_reminder(member_id uuid, channel text)
returns public.reminders
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := private.front_desk_member(log_reminder.member_id);
  r public.reminders;
begin
  if log_reminder.channel is null or log_reminder.channel not in ('sms', 'viber') then
    raise exception 'errors.invalidInput';
  end if;
  insert into public.reminders (gym_id, member_id, sent_by, channel)
    values (p.gym_id, p.id, private.my_profile_id(), log_reminder.channel)
    returning * into r;
  return r;
end $$;

revoke execute on function public.log_reminder(uuid, text) from public, anon;
grant execute on function public.log_reminder(uuid, text) to authenticated;
