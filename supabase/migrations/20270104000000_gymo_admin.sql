-- Gymo admin console: the Gymo team confirms subscription payments, looks after gyms' plans and
-- sets the wallet accounts gyms pay to. Admins are ordinary Gymo logins listed in private.gymo_admins:
--   select private.add_gymo_admin('09 123 456 789');

create table private.gymo_admins (
  auth_user_id uuid primary key references auth.users on delete cascade,
  added_at timestamptz not null default now()
);

create function private.is_gymo_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.gymo_admins where auth_user_id = auth.uid())
$$;
revoke execute on function private.is_gymo_admin() from public, anon;
grant execute on function private.is_gymo_admin() to authenticated;

/** Makes the login with this phone number a Gymo admin. Only from SQL (the database owner). */
create function private.add_gymo_admin(phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
begin
  select u.id into uid from auth.users u where u.email = private.phone_key(add_gymo_admin.phone) || '@phone.gymo.app';
  if uid is null then raise exception 'No Gymo login uses %', phone; end if;
  insert into private.gymo_admins (auth_user_id) values (uid) on conflict do nothing;
  return uid;
end $$;
revoke execute on function private.add_gymo_admin(text) from public, anon, authenticated;

create function public.am_i_gymo_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_gymo_admin()
$$;
revoke execute on function public.am_i_gymo_admin() from public, anon;
grant execute on function public.am_i_gymo_admin() to authenticated;

-- An admin action may change a locked gym (that is how it gets unlocked). Admin functions set
-- gymo.admin for their own transaction; the flag only counts for a real admin.
create or replace function private.block_locked_gym() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  g uuid;
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if current_setting('gymo.admin', true) = 'on' and private.is_gymo_admin() then return coalesce(new, old); end if;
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

create function private.require_gymo_admin() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_gymo_admin() then raise exception 'errors.notAllowed'; end if;
  perform set_config('gymo.admin', 'on', true);
end $$;
revoke execute on function private.require_gymo_admin() from public, anon, authenticated;

-- Every gym with its owner, plan and activity.
create function public.admin_gyms()
returns table (
  id uuid, name text, phone text, address text, created_at timestamptz, plan text, on_trial boolean,
  paid_until timestamptz, status text, owner_name text, owner_phone text, members integer,
  active_members integer, last_check_in timestamptz, pending boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_gymo_admin() then raise exception 'errors.notAllowed'; end if;
  return query
  select g.id, g.name, g.phone, g.address, g.created_at, g.plan, g.on_trial, g.paid_until, private.gym_status(g.id),
         o.name, o.phone,
         (select count(*)::int from public.profiles m where m.gym_id = g.id and m.role = 'member'),
         (select count(*)::int from public.profiles m where m.gym_id = g.id and m.role = 'member' and m.membership_end > now()),
         (select max(c.at) from public.check_ins c where c.gym_id = g.id),
         exists (select 1 from public.subscription_payments s where s.gym_id = g.id and s.status = 'pending')
    from public.gyms g
    left join lateral (
      select p.name, p.phone from public.profiles p where p.gym_id = g.id and p.role = 'owner' order by p.created_at limit 1
    ) o on true
   order by g.created_at desc;
end $$;

-- Payments to Gymo: every waiting one, and the latest 300 decided ones. same_number marks a
-- transaction number another payment to Gymo already used.
create function public.admin_subscription_payments()
returns table (
  id uuid, gym_id uuid, gym_name text, owner_name text, owner_phone text, plan text, months integer, amount integer,
  method public.payment_method, transaction_no text, proof_path text, status text, note text,
  created_at timestamptz, decided_at timestamptz, same_number boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_gymo_admin() then raise exception 'errors.notAllowed'; end if;
  return query
  select s.id, s.gym_id, g.name, o.name, o.phone, s.plan, s.months, s.amount, s.method, s.transaction_no, s.proof_path,
         s.status, s.note, s.created_at, s.decided_at,
         s.transaction_no is not null and exists (
           select 1 from public.subscription_payments x
            where x.id <> s.id and x.transaction_no = s.transaction_no and x.status in ('pending', 'approved'))
    from (
      (select a.* from public.subscription_payments a where a.status = 'pending')
      union all
      (select d.* from public.subscription_payments d where d.status <> 'pending' order by d.created_at desc limit 300)
    ) s
    join public.gyms g on g.id = s.gym_id
    left join lateral (
      select p.name, p.phone from public.profiles p where p.gym_id = s.gym_id and p.role = 'owner' order by p.created_at limit 1
    ) o on true
   order by s.status <> 'pending', s.created_at desc;
end $$;

create function public.admin_approve_payment(payment_id uuid) returns public.gyms
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_gymo_admin();
  return private.approve_subscription_payment(payment_id);
end $$;

create function public.admin_reject_payment(payment_id uuid, reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_gymo_admin();
  if length(trim(coalesce(reason, ''))) = 0 or length(reason) > 300 then raise exception 'errors.invalidInput'; end if;
  return private.reject_subscription_payment(payment_id, reason);
end $$;

-- Sets a gym's plan and paid time by hand: a longer trial, a gift month, a correction.
create function public.admin_set_gym_subscription(gym uuid, plan text, paid_until timestamptz, on_trial boolean)
returns public.gyms
language plpgsql security definer set search_path = '' as $$
declare
  result public.gyms;
begin
  perform private.require_gymo_admin();
  if not exists (select 1 from public.subscription_plans p where p.id = admin_set_gym_subscription.plan)
     or paid_until is null or paid_until > now() + interval '3 years' or on_trial is null then
    raise exception 'errors.invalidInput';
  end if;
  update public.gyms g
     set plan = admin_set_gym_subscription.plan, paid_until = admin_set_gym_subscription.paid_until,
         on_trial = admin_set_gym_subscription.on_trial
   where g.id = gym returning * into result;
  if not found then raise exception 'errors.notFound'; end if;
  return result;
end $$;

create function public.admin_set_pay_to(method public.payment_method, account_name text, account_no text)
returns public.gymo_pay_to
language plpgsql security definer set search_path = '' as $$
declare
  result public.gymo_pay_to;
begin
  perform private.require_gymo_admin();
  if method = 'cash' or length(trim(coalesce(account_name, ''))) not between 1 and 80
     or length(trim(coalesce(account_no, ''))) not between 4 and 40 then
    raise exception 'errors.invalidInput';
  end if;
  insert into public.gymo_pay_to as p (method, account_name, account_no)
    values (method, trim(account_name), trim(account_no))
    on conflict on constraint gymo_pay_to_pkey do update set account_name = excluded.account_name, account_no = excluded.account_no
    returning * into result;
  return result;
end $$;

create function public.admin_remove_pay_to(method public.payment_method) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_gymo_admin();
  delete from public.gymo_pay_to p where p.method = admin_remove_pay_to.method;
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.admin_gyms()', 'public.admin_subscription_payments()',
    'public.admin_approve_payment(uuid)', 'public.admin_reject_payment(uuid, text)',
    'public.admin_set_gym_subscription(uuid, text, timestamptz, boolean)',
    'public.admin_set_pay_to(public.payment_method, text, text)', 'public.admin_remove_pay_to(public.payment_method)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Admins open the payment screenshots of every gym.
create policy "photos: gymo admin reads billing" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[3] = 'billing' and (select private.is_gymo_admin()));
