-- Family memberships. The owner sets family prices (for 2 to 5 people, by months). The front desk puts
-- 2 to 5 members in a family with one payer, and renews them together: one payment by the payer, and
-- everyone's membership ends on the same day. Families are kept by the desk; members see theirs on Me.
--
-- The payment is the payer's row with family_id and family_size, so it is income once, goes into the
-- cash drawer and profit, and can be paid in parts like any renewal. The others get the renewed push.

-- ---------------------------------------------------------------- family prices
alter table public.gyms add column family_pricing jsonb not null default '[]' check (jsonb_typeof(family_pricing) = 'array');

/** The owner sets the family prices: [{people, months, price}], at most 12, one per people and months. */
create function public.set_family_pricing(prices jsonb)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  g public.gyms;
  clean jsonb;
begin
  select * into g from public.gyms where id = private.my_gym_id();
  if not found or not private.is_gym_owner(g.id) then raise exception 'errors.notAllowed'; end if;
  if prices is null or jsonb_typeof(prices) <> 'array' or jsonb_array_length(prices) > 12 then raise exception 'errors.invalidInput'; end if;
  if exists (
    select 1 from jsonb_array_elements(prices) e
    where jsonb_typeof(e -> 'people') <> 'number' or jsonb_typeof(e -> 'months') <> 'number' or jsonb_typeof(e -> 'price') <> 'number'
       or (e ->> 'people')::numeric not in (2, 3, 4, 5)
       or (e ->> 'months')::numeric <> trunc((e ->> 'months')::numeric) or (e ->> 'months')::numeric not between 1 and 36
       or (e ->> 'price')::numeric <> trunc((e ->> 'price')::numeric) or (e ->> 'price')::numeric not between 1 and 100000000
  ) then
    raise exception 'errors.invalidInput';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('people', people, 'months', months, 'price', price) order by people, months), '[]')
    into clean
    from (select (e ->> 'people')::int as people, (e ->> 'months')::int as months, (e ->> 'price')::int as price
          from jsonb_array_elements(prices) e) x;
  if (select count(*) from jsonb_array_elements(clean)) <> (select count(distinct (e ->> 'people', e ->> 'months')) from jsonb_array_elements(clean) e) then
    raise exception 'errors.familyPriceTwice';
  end if;
  update public.gyms set family_pricing = clean where id = g.id returning * into g;
  return g;
end $$;

-- ---------------------------------------------------------------- families
create table public.families (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  payer_id uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index families_gym on public.families (gym_id);
create index families_payer on public.families (payer_id);

alter table public.profiles add column family_id uuid references public.families on delete set null;
create index profiles_family on public.profiles (family_id);

alter table public.payments add column family_id uuid references public.families on delete set null;
alter table public.payments add column family_size integer check (family_size between 2 and 5);
alter table public.payments add constraint payments_family_months check (family_size is null or months is not null);
create index payments_family on public.payments (family_id);

alter table public.families enable row level security;
create policy "family: desk reads" on public.families for select to authenticated using ((select private.is_gym_staff(gym_id)));
revoke all on public.families from anon, authenticated;
grant select on public.families to authenticated;
create trigger families_locked before insert or update or delete on public.families
  for each row execute function private.block_locked_gym('gym_id');

-- Who is in a family changes only through save_family and delete_family.
create or replace function private.guard_profile_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.id <> old.id or new.gym_id <> old.gym_id or new.role <> old.role
     or new.auth_user_id is distinct from old.auth_user_id
     or new.membership_end is distinct from old.membership_end
     or new.must_change_password is distinct from old.must_change_password
     or new.paused_until is distinct from old.paused_until
     or new.referral_code is distinct from old.referral_code
     or new.referred_by is distinct from old.referred_by
     or new.family_id is distinct from old.family_id
     or new.created_at <> old.created_at then
    raise exception 'errors.notAllowed';
  end if;
  if (new.plan_id is distinct from old.plan_id or new.plan_day <> old.plan_day
      or new.branch_id is distinct from old.branch_id)
     and not private.is_gym_staff(old.gym_id) then
    raise exception 'errors.notAllowed';
  end if;
  return new;
end $$;

/**
 * The front desk makes a family (family_id null) or changes one: its name, its 2 to 5 members and who
 * pays. A member can be in one family only. Members taken out leave the family.
 */
create function public.save_family(family_id uuid, name text, member_ids uuid[], payer_id uuid)
returns public.families
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  f public.families;
  ids uuid[];
begin
  if g is null or not private.is_gym_staff(g) then raise exception 'errors.notAllowed'; end if;
  select array_agg(distinct x) into ids from unnest(member_ids) x;
  if coalesce(cardinality(ids), 0) not between 2 and 5 then raise exception 'errors.familySize'; end if;
  if save_family.name is null or length(trim(save_family.name)) not between 1 and 60 then raise exception 'errors.invalidInput'; end if;
  if (select count(*) from public.profiles p where p.id = any (ids) and p.gym_id = g and p.role = 'member') <> cardinality(ids) then
    raise exception 'errors.notAllowed';
  end if;
  if save_family.payer_id is null or not (save_family.payer_id = any (ids)) then raise exception 'errors.invalidInput'; end if;
  if save_family.family_id is null then
    if exists (select 1 from public.profiles p where p.id = any (ids) and p.family_id is not null) then
      raise exception 'errors.inFamily';
    end if;
    insert into public.families (gym_id, name, payer_id) values (g, trim(save_family.name), save_family.payer_id) returning * into f;
  else
    select * into f from public.families x where x.id = save_family.family_id and x.gym_id = g for update;
    if not found then raise exception 'errors.notAllowed'; end if;
    if exists (select 1 from public.profiles p where p.id = any (ids) and p.family_id is not null and p.family_id <> f.id) then
      raise exception 'errors.inFamily';
    end if;
    update public.families x set name = trim(save_family.name), payer_id = save_family.payer_id where x.id = f.id returning * into f;
    update public.profiles p set family_id = null where p.family_id = f.id and not (p.id = any (ids));
  end if;
  update public.profiles p set family_id = f.id where p.id = any (ids);
  return f;
end $$;

/** The front desk breaks a family up: everyone in it is on their own again. Its payments stay. */
create function public.delete_family(family_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  f public.families;
begin
  select * into f from public.families x where x.id = delete_family.family_id;
  if not found or not private.is_gym_staff(f.gym_id) then raise exception 'errors.notAllowed'; end if;
  update public.profiles p set family_id = null where p.family_id = f.id;
  delete from public.families x where x.id = f.id;
  return f.id;
end $$;

-- ---------------------------------------------------------------- renewing together
/**
 * The front desk renews a whole family: `amount` paid now by the payer (and `owed` left to pay later,
 * when the owner allows it). Everyone ends on the same day: `months` after the latest membership end
 * among them that is still ahead, else after the payment, so nobody loses days. Saved offline and sent
 * again (same request id): recorded once. Returns the payment.
 */
create function public.renew_family(
  family_id uuid, months integer, amount integer, method public.payment_method, proof text default null,
  transaction_no text default null, allow_repeat boolean default false, at_branch uuid default null,
  request_id uuid default null, happened_at timestamptz default null, owed integer default 0)
returns public.payments
language plpgsql security definer set search_path = '' as $$
declare
  f public.families;
  g public.gyms;
  done public.payments;
  t timestamptz;
  people uuid[];
  base timestamptz;
  ends timestamptz;
  last_day date;
  no text := case when renew_family.method <> 'cash' then private.clean_transaction_no(renew_family.transaction_no) end;
begin
  if renew_family.request_id is not null then
    select * into done from public.payments x where x.request_id = renew_family.request_id;
    if found then return done; end if;
  end if;
  select * into f from public.families x where x.id = renew_family.family_id for update;
  if not found or not private.is_gym_staff(f.gym_id) then raise exception 'errors.notAllowed'; end if;
  select * into g from public.gyms where id = f.gym_id;
  select array_agg(p.id order by p.id) into people from public.profiles p where p.family_id = f.id;
  if coalesce(cardinality(people), 0) < 2 then raise exception 'errors.familySize'; end if;
  if f.payer_id is null or not (f.payer_id = any (people)) then raise exception 'errors.familyNoPayer'; end if;
  t := private.desk_time(happened_at);
  if renew_family.months is null or renew_family.months not between 1 and 36
     or renew_family.amount is null or renew_family.amount < 0
     or renew_family.owed is null or renew_family.owed not between 0 and 100000000 then
    raise exception 'errors.invalidInput';
  end if;
  if renew_family.owed > 0 then
    if not g.allow_owing then raise exception 'errors.owingOff'; end if;
    if renew_family.amount < 1 then raise exception 'errors.invalidInput'; end if;
  end if;
  if proof is not null then perform private.check_proof(proof); end if;
  if not coalesce(allow_repeat, false) and exists (
    select 1 from public.payments x where x.gym_id = f.gym_id and x.method = renew_family.method and x.transaction_no = no
  ) then
    raise exception 'errors.transactionUsed';
  end if;
  select greatest(t, coalesce(max(p.membership_end), t)) into base from public.profiles p where p.id = any (people);
  ends := base + make_interval(months => renew_family.months);
  update public.profiles p set membership_end = ends where p.id = any (people);
  -- The payer's payment queues their renewed push (private.push_payment); the others get theirs here.
  insert into public.payments (gym_id, member_id, amount, method, months, proof_path, transaction_no, branch_id, paid_at,
                               request_id, owed, family_id, family_size)
    values (f.gym_id, f.payer_id, renew_family.amount, renew_family.method, renew_family.months, proof, no, at_branch, t,
            renew_family.request_id, renew_family.owed, f.id, cardinality(people))
    returning * into done;
  last_day := (ends at time zone g.timezone)::date;
  perform private.queue_push(array_remove(people, f.payer_id), 'renewed', jsonb_build_object('date', last_day, 'path', '/member/me'));
  return done;
end $$;

/** A member's family: names, who pays and which one is them. Empty when they are in none. */
create function public.my_family()
returns table (family_name text, name text, payer boolean, me boolean)
language sql stable security definer set search_path = '' as $$
  select f.name, p.name, p.id = f.payer_id, p.id = private.my_profile_id()
  from public.profiles me
  join public.families f on f.id = me.family_id
  join public.profiles p on p.family_id = f.id
  where me.id = private.my_profile_id()
  order by p.id = f.payer_id desc, p.name
$$;

revoke execute on function public.set_family_pricing(jsonb) from public, anon;
revoke execute on function public.save_family(uuid, text, uuid[], uuid) from public, anon;
revoke execute on function public.delete_family(uuid) from public, anon;
revoke execute on function public.renew_family(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, integer) from public, anon;
revoke execute on function public.my_family() from public, anon;
grant execute on function public.set_family_pricing(jsonb) to authenticated;
grant execute on function public.save_family(uuid, text, uuid[], uuid) to authenticated;
grant execute on function public.delete_family(uuid) to authenticated;
grant execute on function public.renew_family(uuid, integer, integer, public.payment_method, text, text, boolean, uuid, uuid, timestamptz, integer) to authenticated;
grant execute on function public.my_family() to authenticated;
