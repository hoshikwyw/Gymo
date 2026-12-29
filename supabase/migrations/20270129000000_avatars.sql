-- Profile pictures: a person picks a face from the avatar library (with a color) or uploads a photo;
-- the front desk can also set a member's picture (a photo taken at the counter helps at check-in).
-- With none, the app draws the automatic face from the person's id, as before.
--
-- profiles.avatar is
--   face:<pack>/<character>:#RRGGBB             a library face on that color, or
--   photo:<gym id>/<profile id>/avatar/<file>.jpg  a photo in the gym's folder of the photos bucket
--                                                  (the gym reads it; the uploader's folder).
-- Who may change it follows the profile rules: yourself, the owner, or the front desk for members.

alter table public.profiles add column avatar text
  constraint profiles_avatar_format check (
    avatar is null
    or avatar ~ '^face:[a-z]+/[a-z0-9-]+:#[0-9A-F]{6}$'
    or (avatar ~ '^photo:[0-9a-f-]{36}/[0-9a-f-]{36}/avatar/[0-9a-f-]{32,36}\.jpg$'
        and split_part(substr(avatar, 7), '/', 1) = gym_id::text)
  );

-- Everyone in the gym sees each other's pictures, next to the names they already see.
drop function public.list_gym_people();
create function public.list_gym_people()
returns table (id uuid, name text, role public.app_role, avatar text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.role, p.avatar from public.profiles p where p.gym_id = private.my_gym_id()
$$;
revoke execute on function public.list_gym_people() from public, anon;
grant execute on function public.list_gym_people() to authenticated;
