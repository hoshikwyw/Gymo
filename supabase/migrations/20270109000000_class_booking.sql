-- Class booking. A class on the timetable can have a number of spots; members then book the next
-- session of it from the app, up to 7 days ahead and until it starts. When it is full they join the
-- waiting list, and when someone cancels, the first person waiting gets the spot (and a push).
-- The front desk sees who is booked and can book or cancel for a member.
--
-- A class with no spots (null) is walk-in: nobody books it.

alter table public.gym_classes add column spots smallint
  constraint gym_classes_spots check (spots between 1 and 500);

create table public.class_bookings (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  class_id uuid not null references public.gym_classes on delete cascade,
  class_date date not null,
  member_id uuid not null references public.profiles on delete cascade,
  -- On the waiting list; the waiting list goes in the order people joined it (created_at).
  waiting boolean not null default false,
  -- Who made the booking: the member, or someone at the front desk.
  booked_by uuid references public.profiles on delete set null,
  -- The clock, not now(): bookings made in one transaction still keep their order.
  created_at timestamptz not null default clock_timestamp(),
  constraint class_bookings_once unique (class_id, class_date, member_id)
);
create index class_bookings_gym_day on public.class_bookings (gym_id, class_date);
create index class_bookings_member on public.class_bookings (member_id, class_date);

alter table public.class_bookings enable row level security;

-- Members see their own bookings, the owner and front desk see everyone's. Changes go through the
-- functions below, which check the spots, the dates and the membership.
create policy "booking: own or front desk reads" on public.class_bookings for select to authenticated
  using (member_id = (select private.my_profile_id()) or (select private.is_gym_staff(gym_id)));

grant select on public.class_bookings to authenticated;
revoke all on public.class_bookings from anon;

create trigger class_bookings_locked before insert or update or delete on public.class_bookings
  for each row execute function private.block_locked_gym('gym_id');

-- ---------------------------------------------------------------- helpers

-- When a session starts, in the gym's time zone, compared with the gym's clock now.
create function private.class_started(c public.gym_classes, on_date date) returns boolean
language sql stable set search_path = '' as $$
  select (on_date + c.starts_at) <= (now() at time zone g.timezone)
  from public.gyms g where g.id = c.gym_id
$$;

-- Moves people from the waiting list into free spots, first come first served, and tells them.
create function private.fill_spots(c public.gym_classes, on_date date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  free integer;
  lucky uuid[];
begin
  if c.spots is null or private.class_started(c, on_date) then return; end if;
  select c.spots - count(*) into free from public.class_bookings
  where class_id = c.id and class_date = on_date and not waiting;
  if free <= 0 then return; end if;
  with next_up as (
    select id from public.class_bookings
    where class_id = c.id and class_date = on_date and waiting
    order by created_at, id limit free
  ), moved as (
    update public.class_bookings b set waiting = false
    from next_up where b.id = next_up.id
    returning b.member_id
  )
  select array_agg(member_id) into lucky from moved;
  if lucky is null then return; end if;
  perform private.queue_push(lucky, 'classSpot', jsonb_build_object(
    'name', c.name, 'date', on_date, 'time', to_char(c.starts_at, 'HH24:MI'), 'path', '/member/today'));
end $$;

-- The member a booking is for: the caller themself, or (for the front desk) the given member.
-- Either way the membership must allow training on the day of the class.
create function private.booking_member(member uuid, on_date date) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  refusal text;
begin
  if member is null or member = private.my_profile_id() then
    select * into p from public.profiles where auth_user_id = auth.uid() for update;
    if not found or p.role <> 'member' then raise exception 'errors.notAllowed'; end if;
  else
    p := private.front_desk_member(member);
  end if;
  refusal := private.training_refusal(p);
  if refusal is not null then raise exception using message = refusal; end if;
  if (select (p.membership_end at time zone g.timezone)::date < on_date from public.gyms g where g.id = p.gym_id) then
    raise exception 'errors.endsBeforeClass';
  end if;
  return p;
end $$;

-- Loads and locks a bookable class session in the caller's gym. Locking the class makes bookings
-- of the same class wait for each other, so two people can't take the last spot.
create function private.bookable_class(class uuid, on_date date) returns public.gym_classes
language plpgsql security definer set search_path = '' as $$
declare
  c public.gym_classes;
  today date;
begin
  select * into c from public.gym_classes where id = bookable_class.class for update;
  if not found or c.gym_id <> private.my_gym_id() then raise exception 'errors.notFound'; end if;
  if c.spots is null then raise exception 'errors.noBooking'; end if;
  today := private.gym_today(c.gym_id);
  if on_date is null or on_date < today or on_date > today + 6 or extract(isodow from on_date) <> c.weekday then
    raise exception 'errors.invalidInput';
  end if;
  if private.class_started(c, on_date) then raise exception 'errors.classStarted'; end if;
  return c;
end $$;

-- ---------------------------------------------------------------- functions the app calls

-- Books a spot, or a place on the waiting list when the class is full. Booking twice is harmless.
-- `member`: for the front desk, the member to book; members leave it out.
create function public.book_class(class uuid, on_date date, member uuid default null)
returns public.class_bookings
language plpgsql security definer set search_path = '' as $$
declare
  c public.gym_classes := private.bookable_class(book_class.class, on_date);
  p public.profiles := private.booking_member(book_class.member, on_date);
  b public.class_bookings;
  taken integer;
begin
  select * into b from public.class_bookings where class_id = c.id and class_date = on_date and member_id = p.id;
  if found then return b; end if;
  select count(*) into taken from public.class_bookings where class_id = c.id and class_date = on_date and not waiting;
  insert into public.class_bookings (gym_id, class_id, class_date, member_id, waiting, booked_by)
  values (c.gym_id, c.id, on_date, p.id, taken >= c.spots, private.my_profile_id())
  returning * into b;
  return b;
end $$;

-- Gives up a spot (or a place on the waiting list) before the class starts. The spot goes to the
-- first person waiting. The front desk may cancel for any member, also one whose membership ended.
create function public.cancel_booking(class uuid, on_date date, member uuid default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.gym_classes;
  who uuid := coalesce(cancel_booking.member, private.my_profile_id());
  gone uuid;
begin
  select * into c from public.gym_classes where id = cancel_booking.class for update;
  if not found or c.gym_id <> private.my_gym_id() then raise exception 'errors.notFound'; end if;
  if who <> private.my_profile_id() and not private.is_gym_staff(c.gym_id) then raise exception 'errors.notAllowed'; end if;
  if private.class_started(c, on_date) then raise exception 'errors.classStarted'; end if;
  delete from public.class_bookings where class_id = c.id and class_date = on_date and member_id = who
  returning id into gone;
  if gone is null then raise exception 'errors.notFound'; end if;
  perform private.fill_spots(c, on_date);
  return gone;
end $$;

-- How full each bookable session of the next 7 days is, and the caller's own booking and place in
-- the waiting list. Members see counts only, never who else booked.
create function public.class_spots()
returns table (class_id uuid, class_date date, booked integer, waiting integer, mine text, place integer)
language sql stable security definer set search_path = '' as $$
  with me as (select private.my_profile_id() as id, private.my_gym_id() as gym),
  sessions as (
    select c.id, (private.gym_today(c.gym_id) + d) as day
    from public.gym_classes c, me, generate_series(0, 6) d
    where c.gym_id = me.gym and c.spots is not null
      and extract(isodow from private.gym_today(c.gym_id) + d) = c.weekday
  ),
  ranked as (
    select b.*, case when b.waiting then row_number() over (
      partition by b.class_id, b.class_date, b.waiting order by b.created_at, b.id) end as pos
    from public.class_bookings b, me
    where b.gym_id = me.gym and b.class_date >= private.gym_today(me.gym)
  )
  select s.id, s.day,
    (count(r.id) filter (where not r.waiting))::integer,
    (count(r.id) filter (where r.waiting))::integer,
    max(case when r.member_id = me.id then (case when r.waiting then 'waiting' else 'booked' end) end),
    max(case when r.member_id = me.id then r.pos end)::integer
  from sessions s cross join me
  left join ranked r on r.class_id = s.id and r.class_date = s.day
  group by s.id, s.day
$$;

-- ---------------------------------------------------------------- when the owner changes a class

-- More spots: people waiting move in. A new day: the old bookings no longer fit and are dropped.
-- No more booking (spots null): upcoming bookings are dropped. Fewer spots: everyone booked keeps
-- their spot; new bookings wait until there is room.
create function private.class_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d date;
begin
  if new.weekday <> old.weekday or new.spots is null then
    delete from public.class_bookings where class_id = new.id and class_date >= private.gym_today(new.gym_id);
  elsif new.spots > coalesce(old.spots, 0) then
    for d in select distinct class_date from public.class_bookings
             where class_id = new.id and waiting and class_date >= private.gym_today(new.gym_id) loop
      perform private.fill_spots(new, d);
    end loop;
  end if;
  return new;
end $$;

create trigger gym_classes_changed after update of weekday, spots on public.gym_classes
  for each row execute function private.class_changed();

-- ---------------------------------------------------------------- grants

revoke execute on function private.class_started(public.gym_classes, date) from public, anon, authenticated;
revoke execute on function private.fill_spots(public.gym_classes, date) from public, anon, authenticated;
revoke execute on function private.booking_member(uuid, date) from public, anon, authenticated;
revoke execute on function private.bookable_class(uuid, date) from public, anon, authenticated;
revoke execute on function private.class_changed() from public, anon, authenticated;
revoke execute on function public.book_class(uuid, date, uuid) from public, anon;
revoke execute on function public.cancel_booking(uuid, date, uuid) from public, anon;
revoke execute on function public.class_spots() from public, anon;
grant execute on function public.book_class(uuid, date, uuid) to authenticated;
grant execute on function public.cancel_booking(uuid, date, uuid) to authenticated;
grant execute on function public.class_spots() to authenticated;
