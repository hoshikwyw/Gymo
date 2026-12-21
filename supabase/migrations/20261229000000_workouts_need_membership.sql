-- Workouts are for members in good standing: while a membership is paused, expired or not paid
-- yet, the member can neither read the gym's plans nor log a workout. Their past workouts, body
-- progress and food diary stay theirs to read.

-- Why this person may not train today, or null when they may. A membership lasts through its last
-- day in the gym's calendar, the same as the app shows it. Owners and staff are never refused.
create function private.training_refusal(p public.profiles) returns text
language sql stable set search_path = '' as $$
  select case
    when p.role <> 'member' then null
    when p.membership_end is null
      or (p.membership_end at time zone g.timezone)::date < (now() at time zone g.timezone)::date then 'errors.expired'
    when p.paused_until >= (now() at time zone g.timezone)::date then 'errors.paused'
  end
  from public.gyms g where g.id = p.gym_id
$$;

create function private.may_train() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.auth_user_id = (select auth.uid()) and private.training_refusal(p) is null
  )
$$;

drop policy "plan: gym reads" on public.plans;
create policy "plan: gym reads, members while paid up" on public.plans for select to authenticated
  using (gym_id = (select private.my_gym_id()) and (select private.may_train()));

-- Same as before, plus the membership check.
create or replace function public.finish_workout(completed text[], weights jsonb default '{}')
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  pl public.plans;
  n integer;
  d integer;
  refusal text;
  w jsonb := private.clean_weights(weights, completed);
begin
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found then raise exception 'errors.notAllowed'; end if;
  refusal := private.training_refusal(p);
  if refusal is not null then raise exception using message = refusal; end if;
  select * into pl from public.plans where id = p.plan_id;
  if not found then raise exception 'errors.noPlan'; end if;
  n := jsonb_array_length(pl.days);
  if n = 0 then raise exception 'errors.noPlan'; end if;
  d := p.plan_day % n;
  insert into public.workout_logs (gym_id, member_id, plan_id, day_index, completed, weights)
    values (p.gym_id, p.id, pl.id, d, coalesce(completed, '{}'), w);
  update public.profiles set plan_day = (d + 1) % n where id = p.id returning * into p;
  return p;
end $$;

revoke execute on function private.training_refusal(public.profiles) from public, anon, authenticated;
revoke execute on function private.may_train() from public, anon;
grant execute on function private.may_train() to authenticated;
