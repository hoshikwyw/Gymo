-- Gymo subscriptions: each gym has a plan and a paid-until date.
--   trial / active  until paid_until
--   grace           7 more days: everything still works, the owner is reminded
--   locked          read-only: nothing new can be recorded, nothing is deleted, export still works
-- The owner pays by KBZPay, WavePay or AYA Pay and sends the screenshot; Gymo confirms it, which
-- moves paid_until forward. Must match src/lib/subscription.ts.

-- ---------------------------------------------------------------- plans and prices
create table public.subscription_plans (
  id text primary key,
  price integer not null check (price > 0),        -- Ks a month
  member_limit integer check (member_limit > 0),   -- active members; null = no limit
  sort integer not null
);
insert into public.subscription_plans (id, price, member_limit, sort) values
  ('starter', 30000, 100, 1),
  ('growth', 60000, 300, 2),
  ('multi', 120000, null, 3);
alter table public.subscription_plans enable row level security;
create policy "plans: everyone reads" on public.subscription_plans for select to anon, authenticated using (true);
grant select on public.subscription_plans to anon, authenticated;

-- Where gyms send the money. Filled in by Gymo (SQL editor for now, the admin console later).
create table public.gymo_pay_to (
  method public.payment_method primary key check (method <> 'cash'),
  account_name text not null,
  account_no text not null
);
alter table public.gymo_pay_to enable row level security;
create policy "pay to: signed in reads" on public.gymo_pay_to for select to authenticated using (true);
grant select on public.gymo_pay_to to authenticated;

-- ---------------------------------------------------------------- the gym's subscription
alter table public.gyms
  add column plan text not null default 'starter' references public.subscription_plans,
  add column on_trial boolean not null default true,
  -- New gyms, and the gyms already here, start a 30-day free trial.
  add column paid_until timestamptz not null default now() + interval '30 days';

create function private.gym_status(g uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when now() < paid_until then case when on_trial then 'trial' else 'active' end
    when now() < paid_until + interval '7 days' then 'grace'
    else 'locked'
  end
  from public.gyms where id = g
$$;
revoke execute on function private.gym_status(uuid) from public, anon;
grant execute on function private.gym_status(uuid) to authenticated;

-- Only Gymo changes the plan and the dates (functions running as the database owner).
create function private.guard_gym_subscription() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.plan <> old.plan or new.on_trial <> old.on_trial or new.paid_until <> old.paid_until) then
    raise exception 'errors.notAllowed';
  end if;
  return new;
end $$;
create trigger gyms_subscription_guard before update on public.gyms
  for each row execute function private.guard_gym_subscription();

-- ---------------------------------------------------------------- read-only when locked
-- Every change a signed-in person makes to a locked gym's data is refused, also through the
-- server functions (they run as the owner, but auth.uid() still says who asked). Exceptions:
-- your own profile (name, phone, password), and paying Gymo.
create function private.block_locked_gym() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  g uuid;
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if tg_table_name = 'profiles' and tg_op = 'UPDATE' then
    if old.auth_user_id = auth.uid() then return new; end if;
  end if;
  g := case tg_argv[0]
    when 'post_id' then (select gym_id from public.posts where id = (rec ->> 'post_id')::uuid)
    else (rec ->> tg_argv[0])::uuid
  end;
  if g is not null and private.gym_status(g) = 'locked' then
    raise exception 'errors.gymLocked';
  end if;
  return coalesce(new, old);
end $$;
revoke execute on function private.block_locked_gym() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['plans', 'profiles', 'payments', 'exercises', 'workout_logs', 'check_ins', 'body_logs',
    'food_logs', 'posts', 'announcements', 'gym_checkin_codes', 'progress_photos', 'gym_classes',
    'membership_pauses', 'reminders'] loop
    execute format('create trigger %I before insert or update or delete on public.%I
      for each row execute function private.block_locked_gym(%L)', t || '_locked', t, 'gym_id');
  end loop;
  foreach t in array array['post_likes', 'comments'] loop
    execute format('create trigger %I before insert or update or delete on public.%I
      for each row execute function private.block_locked_gym(%L)', t || '_locked', t, 'post_id');
  end loop;
end $$;
create trigger gyms_locked before update on public.gyms
  for each row execute function private.block_locked_gym('id');

-- ---------------------------------------------------------------- paying Gymo
create table public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  plan text not null references public.subscription_plans,
  months integer not null check (months in (1, 3, 6, 12)),
  amount integer not null check (amount > 0),
  method public.payment_method not null check (method <> 'cash'),
  transaction_no text,
  proof_path text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  note text,
  requested_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index subscription_payments_gym on public.subscription_payments (gym_id, created_at desc);
-- One payment waiting at a time, so Gymo never confirms the same month twice.
create unique index subscription_payments_one_pending on public.subscription_payments (gym_id) where status = 'pending';
alter table public.subscription_payments enable row level security;
create policy "subscription payment: owner reads" on public.subscription_payments for select to authenticated
  using ((select private.is_gym_owner(gym_id)));
grant select on public.subscription_payments to authenticated;

-- The owner sends a payment with its screenshot (uploaded to <gym>/<owner>/billing/ first).
create function public.request_subscription_payment(
  plan text, months integer, method public.payment_method, proof text, transaction_no text default null)
returns public.subscription_payments
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
  price integer;
  pay public.subscription_payments;
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  select p.price into price from public.subscription_plans p where p.id = request_subscription_payment.plan;
  if price is null or months not in (1, 3, 6, 12) or method = 'cash' then raise exception 'errors.invalidInput'; end if;
  if proof is null or proof !~ ('^' || g || '/' || private.my_profile_id() || '/billing/[0-9a-f-]{32,36}\.jpg$')
     or not exists (select 1 from storage.objects where bucket_id = 'photos' and name = proof)
     or exists (select 1 from public.subscription_payments where proof_path = proof) then
    raise exception 'errors.proofRequired';
  end if;
  if exists (select 1 from public.subscription_payments where gym_id = g and status = 'pending') then
    raise exception 'errors.paymentPending';
  end if;
  insert into public.subscription_payments (gym_id, plan, months, amount, method, transaction_no, proof_path, requested_by)
    values (g, request_subscription_payment.plan, months, price * months, method,
            private.clean_transaction_no(transaction_no), proof, private.my_profile_id())
    returning * into pay;
  return pay;
end $$;

-- The owner takes back a payment Gymo has not looked at yet (wrong plan, wrong screenshot).
create function public.cancel_subscription_payment(payment_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscription_payments set status = 'cancelled', decided_at = now()
   where id = payment_id and status = 'pending' and private.is_gym_owner(gym_id);
  if not found then raise exception 'errors.notAllowed'; end if;
  return payment_id;
end $$;

-- Gymo confirms a payment: the gym moves to that plan, paid from today or from the end of the
-- time already paid, whichever is later. Run as the database owner (SQL editor, admin console).
create function private.approve_subscription_payment(payment_id uuid)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  pay public.subscription_payments;
  gym public.gyms;
begin
  update public.subscription_payments set status = 'approved', decided_at = now()
   where id = payment_id and status = 'pending' returning * into pay;
  if not found then raise exception 'errors.notFound'; end if;
  update public.gyms
     set plan = pay.plan, on_trial = false,
         paid_until = greatest(paid_until, now()) + make_interval(months => pay.months)
   where id = pay.gym_id returning * into gym;
  return gym;
end $$;

create function private.reject_subscription_payment(payment_id uuid, reason text)
returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscription_payments set status = 'rejected', note = nullif(trim(reason), ''), decided_at = now()
   where id = payment_id and status = 'pending';
  if not found then raise exception 'errors.notFound'; end if;
  return payment_id;
end $$;

revoke execute on function public.request_subscription_payment(text, integer, public.payment_method, text, text) from public, anon;
revoke execute on function public.cancel_subscription_payment(uuid) from public, anon;
revoke execute on function private.approve_subscription_payment(uuid) from public, anon, authenticated;
revoke execute on function private.reject_subscription_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.request_subscription_payment(text, integer, public.payment_method, text, text) to authenticated;
grant execute on function public.cancel_subscription_payment(uuid) to authenticated;

-- ---------------------------------------------------------------- the screenshots
-- billing/ screenshots: only the owner opens them, and one in use cannot be deleted.
create or replace function private.is_payment_proof(file text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.payments where proof_path = file)
      or exists (select 1 from public.subscription_payments where proof_path = file)
$$;

drop policy "photos: gym reads" on storage.objects;
create policy "photos: gym reads" on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = (select private.my_gym_id())::text
    and case coalesce((storage.foldername(name))[3], '')
      when 'private' then (storage.foldername(name))[2] = (select private.my_profile_id())::text
      when 'payments' then (select private.is_gym_staff(private.my_gym_id())) or private.is_my_payment_proof(name)
      when 'billing' then (select private.is_gym_owner(private.my_gym_id()))
      else true
    end
  );

drop policy "photos: delete own or as owner" on storage.objects;
create policy "photos: delete own or as owner" on storage.objects for delete to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = (select private.my_gym_id())::text
    and not ((storage.foldername(name))[3] = 'billing' and private.is_payment_proof(name))
    and ((select private.is_gym_owner(private.my_gym_id()))
         or ((storage.foldername(name))[2] = (select private.my_profile_id())::text and not private.is_payment_proof(name)))
  );
