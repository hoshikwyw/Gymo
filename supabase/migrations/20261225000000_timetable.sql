-- Opening hours and a weekly class timetable, set by the owner and shown to members.
-- Times are the gym's wall-clock times ("18:00"), in the gym's own time zone.

-- Opening hours: 7 entries, Monday first. Each is {"open": "HH:MM", "close": "HH:MM"} with
-- close after open, or null for a day the gym is closed. The whole column is null until set.
create function private.valid_hours(h jsonb)
returns boolean
language sql immutable set search_path = '' as $$
  select h is null or (
    jsonb_typeof(h) = 'array' and jsonb_array_length(h) = 7 and not exists (
      select 1 from jsonb_array_elements(h) d
      where jsonb_typeof(d) <> 'null' and not (
        jsonb_typeof(d) = 'object'
        and (d ->> 'open') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and (d ->> 'close') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and (d ->> 'close') > (d ->> 'open')
      )
    )
  )
$$;

alter table public.gyms add column hours jsonb
  constraint gyms_hours_valid check (private.valid_hours(hours));

-- Weekly classes: one row per class per weekday (1 = Monday … 7 = Sunday).
create table public.gym_classes (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  weekday smallint not null check (weekday between 1 and 7),
  starts_at time not null,
  minutes smallint not null check (minutes between 10 and 240),
  name text not null check (length(trim(name)) between 1 and 60),
  coach text not null default '' check (length(coach) <= 60),
  created_at timestamptz not null default now()
);
create index gym_classes_gym on public.gym_classes (gym_id, weekday, starts_at);

alter table public.gym_classes enable row level security;

create policy "class: gym reads" on public.gym_classes for select to authenticated
  using (gym_id = (select private.my_gym_id()));
create policy "class: owner adds" on public.gym_classes for insert to authenticated
  with check ((select private.is_gym_owner(gym_id)));
create policy "class: owner edits" on public.gym_classes for update to authenticated
  using ((select private.is_gym_owner(gym_id))) with check ((select private.is_gym_owner(gym_id)));
create policy "class: owner deletes" on public.gym_classes for delete to authenticated
  using ((select private.is_gym_owner(gym_id)));

grant select, insert, update, delete on public.gym_classes to authenticated;
revoke all on public.gym_classes from anon;
