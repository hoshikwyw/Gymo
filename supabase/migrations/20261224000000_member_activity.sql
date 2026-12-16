-- For the owner's member export: each member's last visit and visits in the last 30 days,
-- worked out in the database so the app does not download every check-in ever made.
create function public.member_activity()
returns table (member_id uuid, last_visit timestamptz, visits_30d integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  return query
    select p.id, max(c.at), (count(*) filter (where c.at >= now() - interval '30 days'))::integer
    from public.profiles p
    left join public.check_ins c on c.member_id = p.id
    where p.gym_id = g and p.role = 'member'
    group by p.id;
end $$;

revoke execute on function public.member_activity() from public, anon;
grant execute on function public.member_activity() to authenticated;
