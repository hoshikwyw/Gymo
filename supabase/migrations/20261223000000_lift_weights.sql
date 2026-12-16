-- Lift weights: when finishing a workout, a member can note the weight they lifted for each
-- exercise. The app shows last time's weight while training, and personal bests in Progress.

-- Exercise id -> kg lifted (the working weight). Only exercises done in that workout.
alter table public.workout_logs add column weights jsonb not null default '{}'
  constraint workout_logs_weights_object check (jsonb_typeof(weights) = 'object');

-- Checks the weights a member sends: an object of exercise id -> kg, only for exercises
-- ticked in that workout, each between 0.5 and 500 kg. Kept to one decimal place.
create function private.clean_weights(weights jsonb, completed text[])
returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  k text;
  v jsonb;
  kg numeric;
  out jsonb := '{}'::jsonb;
begin
  if weights is null then return '{}'::jsonb; end if;
  if jsonb_typeof(weights) <> 'object' then raise exception 'errors.invalidInput'; end if;
  for k, v in select * from jsonb_each(weights) loop
    if not (k = any (coalesce(completed, '{}'))) or jsonb_typeof(v) <> 'number' then
      raise exception 'errors.invalidInput';
    end if;
    kg := round((v #>> '{}')::numeric, 1);
    if kg < 0.5 or kg > 500 then raise exception 'errors.invalidInput'; end if;
    out := out || jsonb_build_object(k, kg);
  end loop;
  return out;
end $$;

revoke all on function private.clean_weights(jsonb, text[]) from public;

-- finish_workout gains the weights (optional, so older app versions keep working).
drop function public.finish_workout(text[]);

create function public.finish_workout(completed text[], weights jsonb default '{}')
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  pl public.plans;
  n integer;
  d integer;
  w jsonb := private.clean_weights(weights, completed);
begin
  select * into p from public.profiles where auth_user_id = auth.uid() for update;
  if not found then raise exception 'errors.notAllowed'; end if;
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

revoke execute on function public.finish_workout(text[], jsonb) from public, anon;
grant execute on function public.finish_workout(text[], jsonb) to authenticated;
