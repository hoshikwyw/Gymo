-- Class reminders and attendance. About an hour before a booked class, the member gets a push. At the
-- class the front desk marks who came and who missed it; a member who checks in with the QR around
-- the class time is marked as came by itself. The owner's monthly report shows, per class, how many
-- booked, came and missed, and which members often book and don't come.

alter table public.class_bookings
  -- null: not marked yet; true: came; false: booked and didn't come.
  add column attended boolean,
  add column marked_by uuid references public.profiles on delete set null,
  add column marked_at timestamptz,
  -- When the "starts soon" push was queued, so it goes once.
  add column reminded_at timestamptz;

-- When a session starts, as a moment in time.
create function private.session_start(c public.gym_classes, on_date date) returns timestamptz
language sql stable set search_path = '' as $$
  select (on_date + c.starts_at) at time zone g.timezone from public.gyms g where g.id = c.gym_id
$$;

-- ---------------------------------------------------------------- marking who came
-- The front desk marks a booked member as came (true), missed (false) or not marked (null), from half
-- an hour before the class until 6 days after.
create function public.mark_attendance(class uuid, on_date date, member uuid, came boolean)
returns public.class_bookings
language plpgsql security definer set search_path = '' as $$
declare
  c public.gym_classes;
  b public.class_bookings;
begin
  select * into c from public.gym_classes where id = mark_attendance.class;
  if not found or not private.is_gym_staff(c.gym_id) then raise exception 'errors.notAllowed'; end if;
  if on_date is null or on_date > private.gym_today(c.gym_id) or on_date < private.gym_today(c.gym_id) - 6 then
    raise exception 'errors.invalidInput';
  end if;
  if private.session_start(c, on_date) - interval '30 minutes' > now() then raise exception 'errors.classNotStarted'; end if;
  update public.class_bookings
     set attended = came, marked_by = private.my_profile_id(), marked_at = now()
   where class_id = c.id and class_date = on_date and member_id = mark_attendance.member and not waiting
  returning * into b;
  if not found then raise exception 'errors.notFound'; end if;
  return b;
end $$;

-- A check-in from 90 minutes before a booked class until it ends counts as coming to it.
create function private.check_in_marks_class() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.member_id is null then return new; end if;
  update public.class_bookings b
     set attended = true, marked_at = now()
    from public.gym_classes c
   where c.id = b.class_id and b.member_id = new.member_id and not b.waiting and b.attended is null
     and b.class_date = (new.at at time zone (select timezone from public.gyms where id = new.gym_id))::date
     and new.at between private.session_start(c, b.class_date) - interval '90 minutes'
                    and private.session_start(c, b.class_date) + make_interval(mins => c.minutes);
  return new;
end $$;
create trigger check_ins_mark_class after insert on public.check_ins
  for each row execute function private.check_in_marks_class();

-- ---------------------------------------------------------------- reminders
-- Run every 5 minutes: queues "starts soon" for booked sessions starting within the hour. Bookings
-- made less than an hour before the class get none (they know), and neither do people still waiting.
create function private.queue_class_reminders()
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select b.id, b.member_id, c.name, c.starts_at
    from public.class_bookings b
    join public.gym_classes c on c.id = b.class_id
    where not b.waiting and b.reminded_at is null
      and b.class_date between current_date - 1 and current_date + 1
      and private.session_start(c, b.class_date) between now() and now() + interval '60 minutes'
      and b.created_at < private.session_start(c, b.class_date) - interval '60 minutes'
      and private.gym_status(b.gym_id) <> 'locked'
    for update of b skip locked
  loop
    update public.class_bookings set reminded_at = now() where id = r.id;
    perform private.queue_push(array[r.member_id], 'classSoon',
      jsonb_build_object('name', r.name, 'time', to_char(r.starts_at, 'HH24:MI'), 'path', '/member/today'));
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- the owner's report
-- For one month (up to today): per class name, sessions held with bookings, spots booked, came,
-- missed and not marked; and the members who missed two or more booked classes that month.
create function public.class_report(month date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  m_start date := date_trunc('month', class_report.month)::date;
  m_end date := least((date_trunc('month', class_report.month) + interval '1 month')::date - 1, private.gym_today(private.my_gym_id()));
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  return jsonb_build_object(
    'classes', coalesce((
      select jsonb_agg(x order by x.booked desc, x.name) from (
        select c.name,
               count(distinct (b.class_id, b.class_date))::integer as sessions,
               count(*)::integer as booked,
               count(*) filter (where b.attended)::integer as came,
               count(*) filter (where b.attended = false)::integer as missed,
               count(*) filter (where b.attended is null)::integer as unmarked
        from public.class_bookings b join public.gym_classes c on c.id = b.class_id
        where b.gym_id = g and not b.waiting and b.class_date between m_start and m_end
        group by c.name
      ) x), '[]'::jsonb),
    'missers', coalesce((
      select jsonb_agg(x order by x.missed desc, x.name) from (
        select p.id as member_id, p.name,
               count(*) filter (where b.attended = false)::integer as missed,
               count(*)::integer as booked
        from public.class_bookings b join public.profiles p on p.id = b.member_id
        where b.gym_id = g and not b.waiting and b.class_date between m_start and m_end
        group by p.id, p.name
        having count(*) filter (where b.attended = false) >= 2
      ) x), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on function private.session_start(public.gym_classes, date) from public, anon, authenticated;
revoke execute on function private.check_in_marks_class() from public, anon, authenticated;
revoke execute on function private.queue_class_reminders() from public, anon, authenticated;
revoke execute on function public.mark_attendance(uuid, date, uuid, boolean) from public, anon;
revoke execute on function public.class_report(date) from public, anon;
grant execute on function public.mark_attendance(uuid, date, uuid, boolean) to authenticated;
grant execute on function public.class_report(date) to authenticated;

select cron.schedule('gymo-class-reminders', '*/5 * * * *', 'select private.queue_class_reminders()');
