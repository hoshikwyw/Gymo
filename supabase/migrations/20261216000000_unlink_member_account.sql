-- The owner can unlink a member's app account, for example when someone joined with
-- another person's phone number. The member's history stays; the account loses access
-- and can join again with the gym code.
create function public.unlink_member_account(member_id uuid)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = member_id for update;
  if not found or not private.is_gym_owner(p.gym_id) or p.role <> 'member' then
    raise exception 'errors.notAllowed';
  end if;
  update public.profiles set auth_user_id = null where id = p.id returning * into p;
  return p;
end $$;

revoke execute on function public.unlink_member_account(uuid) from public, anon;
grant execute on function public.unlink_member_account(uuid) to authenticated;
