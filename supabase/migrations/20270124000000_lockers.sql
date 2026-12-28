-- Locker rental. The owner adds numbered lockers at each branch and sets one monthly price. The front
-- desk rents a free locker to a member for some months (paid like any payment: cash or a wallet), extends
-- it, or takes it back early. A locker is free again once its last day has passed.
--
-- The rent is a payment with locker_months (no membership months), so it is income, goes into the cash
-- drawer and profit, and adds no membership time. Each rental keeps its own first and last day; extending
-- adds a rental that starts the day after the last one ends.

-- ---------------------------------------------------------------- the price
alter table public.gyms add column locker_price integer not null default 0 check (locker_price between 0 and 10000000);

/** The owner sets the monthly rent of a locker (0: not set). */
create function public.set_locker_price(price integer)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if set_locker_price.price is null or set_locker_price.price not between 0 and 10000000 then raise exception 'errors.invalidInput'; end if;
  update public.gyms set locker_price = set_locker_price.price where id = g.id returning * into g;
  return g;
end $$;

-- ---------------------------------------------------------------- the lockers
create table public.lockers (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  branch_id uuid not null references public.branches on delete cascade,
  number text not null check (length(number) between 1 and 10),
  -- Taken off: a locker that was rented once is kept for its history instead of deleted.
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index lockers_number on public.lockers (branch_id, lower(number)) where active;
create index lockers_gym on public.lockers (gym_id);

-- ---------------------------------------------------------------- rentals
alter table public.payments add column locker_months integer check (locker_months between 1 and 12);
alter table public.payments drop constraint payments_one_kind;
alter table public.payments add constraint payments_one_kind check (num_nonnulls(months, pt_sessions, pays_off, locker_months) = 1);

create table public.locker_rentals (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  locker_id uuid not null references public.lockers on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  payment_id uuid unique references public.payments on delete set null,
  from_date date not null,
  until date not null check (until >= from_date),
  -- Taken back before its last day.
  ended_at timestamptz,
  rented_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  request_id uuid unique
);
create index locker_rentals_locker on public.locker_rentals (locker_id, until desc);
create index locker_rentals_member on public.locker_rentals (member_id);
create index locker_rentals_gym on public.locker_rentals (gym_id, until);
create index locker_rentals_rented_by on public.locker_rentals (rented_by);

alter table public.lockers enable row level security;
alter table public.locker_rentals enable row level security;
-- Everyone in the gym may see the lockers (numbers only); rentals: the desk, and members their own.
create policy "locker: gym reads" on public.lockers for select to authenticated using (gym_id = (select private.my_gym_id()));
create policy "locker rental: desk or own reads" on public.locker_rentals for select to authenticated
  using ((select private.is_gym_staff(gym_id)) or member_id = (select private.my_profile_id()));
revoke all on public.lockers, public.locker_rentals from anon, authenticated;
grant select on public.lockers, public.locker_rentals to authenticated;
create trigger lockers_locked before insert or update or delete on public.lockers
  for each row execute function private.block_locked_gym('gym_id');
create trigger locker_rentals_locked before insert or update or delete on public.locker_rentals
  for each row execute function private.block_locked_gym('gym_id');

/** A locker's rental that runs on `day` (not taken back), if any. */
create function private.locker_rental_on(locker uuid, day date) returns public.locker_rentals
language sql stable security definer set search_path = '' as $$
  select * from public.locker_rentals
  where locker_id = locker and ended_at is null and day between from_date and until
  order by until desc limit 1
$$;
revoke execute on function private.locker_rental_on(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------- the owner's lockers
/** The owner adds lockers by number at a branch (default: the first). Returns how many were added. */
create function public.add_lockers(numbers text[], at_branch uuid default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  b uuid;
  n text;
  added integer := 0;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  if coalesce(cardinality(numbers), 0) not between 1 and 200 then raise exception 'errors.invalidInput'; end if;
  b := coalesce(at_branch, private.first_branch(g));
  if not exists (select 1 from public.branches where id = b and gym_id = g) then raise exception 'errors.notAllowed'; end if;
  foreach n in array numbers loop
    n := trim(n);
    if length(n) not between 1 and 10 then raise exception 'errors.invalidInput'; end if;
    if exists (select 1 from public.lockers where branch_id = b and active and lower(number) = lower(n)) then
      raise exception 'errors.lockerExists';
    end if;
    insert into public.lockers (gym_id, branch_id, number) values (g, b, n);
    added := added + 1;
  end loop;
  return added;
end $$;

/** The owner takes a locker away: deleted if it was never rented, else kept but taken off. Not while rented. */
create function public.remove_locker(locker_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  l public.lockers;
begin
  select * into l from public.lockers where id = remove_locker.locker_id;
  if not found or not private.is_gym_owner(l.gym_id) then raise exception 'errors.notAllowed'; end if;
  if exists (select 1 from public.locker_rentals r where r.locker_id = l.id and r.ended_at is null
             and r.until >= private.gym_today(l.gym_id)) then
    raise exception 'errors.lockerTaken';
  end if;
  if exists (select 1 from public.locker_rentals r where r.locker_id = l.id) then
    update public.lockers set active = false where id = l.id;
  else
    delete from public.lockers where id = l.id;
  end if;
  return l.id;
end $$;

-- ---------------------------------------------------------------- renting
/**
 * The front desk rents a locker to a member for `months`, paid `amount`. A free locker starts today; the
 * locker the member already rents is extended from the day after it ends. Saved offline and sent again
 * (same request id): recorded once.
 */
create function public.rent_locker(
  locker_id uuid, member_id uuid, months integer, amount integer, method public.payment_method,
  transaction_no text default null, allow_repeat boolean default false, proof text default null,
  request_id uuid default null, happened_at timestamptz default null)
returns public.locker_rentals
language plpgsql security definer set search_path = '' as $$
declare
  l public.lockers;
  p public.profiles;
  r public.locker_rentals;
  cur public.locker_rentals;
  t timestamptz;
  today date;
  starts date;
  pay uuid;
  no text := case when rent_locker.method <> 'cash' then private.clean_transaction_no(rent_locker.transaction_no) end;
begin
  if rent_locker.request_id is not null then
    select * into r from public.locker_rentals x where x.request_id = rent_locker.request_id;
    if found then return r; end if;
  end if;
  p := private.front_desk_member(rent_locker.member_id);
  select * into l from public.lockers x where x.id = rent_locker.locker_id for update;
  if not found or l.gym_id <> p.gym_id then raise exception 'errors.notAllowed'; end if;
  if not l.active then raise exception 'errors.lockerGone'; end if;
  if rent_locker.months is null or rent_locker.months not between 1 and 12
     or rent_locker.amount is null or rent_locker.amount < 0 then
    raise exception 'errors.invalidInput';
  end if;
  t := private.desk_time(happened_at);
  today := (t at time zone (select timezone from public.gyms where id = l.gym_id))::date;
  cur := private.locker_rental_on(l.id, today);
  if cur.id is not null and cur.member_id <> p.id then raise exception 'errors.lockerTaken'; end if;
  -- Extending: from the day after the member's last rental of this locker that is not over.
  select max(x.until) + 1 into starts from public.locker_rentals x
    where x.locker_id = l.id and x.member_id = p.id and x.ended_at is null and x.until >= today;
  starts := coalesce(starts, today);
  if proof is not null then perform private.check_proof(proof); end if;
  if not coalesce(allow_repeat, false) and exists (
    select 1 from public.payments x where x.gym_id = p.gym_id and x.method = rent_locker.method and x.transaction_no = no
  ) then
    raise exception 'errors.transactionUsed';
  end if;
  insert into public.payments (gym_id, member_id, amount, method, locker_months, proof_path, transaction_no, branch_id, paid_at)
    values (p.gym_id, p.id, rent_locker.amount, rent_locker.method, rent_locker.months, proof, no, l.branch_id, t)
    returning id into pay;
  insert into public.locker_rentals (gym_id, locker_id, member_id, payment_id, from_date, until, rented_by, request_id)
    values (l.gym_id, l.id, p.id, pay, starts, (starts + make_interval(months => rent_locker.months))::date - 1,
            private.my_profile_id(), rent_locker.request_id)
    returning * into r;
  return r;
end $$;

/** The front desk takes a locker back before its last day (no money back): it is free again. */
create function public.end_locker_rental(rental_id uuid)
returns public.locker_rentals
language plpgsql security definer set search_path = '' as $$
declare
  r public.locker_rentals;
begin
  select * into r from public.locker_rentals where id = end_locker_rental.rental_id;
  if not found or not private.is_gym_staff(r.gym_id) then raise exception 'errors.notAllowed'; end if;
  if r.ended_at is not null then return r; end if;
  -- Taking the locker back ends this rental and any extension after it.
  update public.locker_rentals set ended_at = now()
    where locker_id = r.locker_id and member_id = r.member_id and ended_at is null and until >= r.from_date;
  select * into r from public.locker_rentals where id = r.id;
  return r;
end $$;

revoke execute on function public.set_locker_price(integer) from public, anon;
revoke execute on function public.add_lockers(text[], uuid) from public, anon;
revoke execute on function public.remove_locker(uuid) from public, anon;
revoke execute on function public.rent_locker(uuid, uuid, integer, integer, public.payment_method, text, boolean, text, uuid, timestamptz) from public, anon;
revoke execute on function public.end_locker_rental(uuid) from public, anon;
grant execute on function public.set_locker_price(integer) to authenticated;
grant execute on function public.add_lockers(text[], uuid) to authenticated;
grant execute on function public.remove_locker(uuid) to authenticated;
grant execute on function public.rent_locker(uuid, uuid, integer, integer, public.payment_method, text, boolean, text, uuid, timestamptz) to authenticated;
grant execute on function public.end_locker_rental(uuid) to authenticated;
