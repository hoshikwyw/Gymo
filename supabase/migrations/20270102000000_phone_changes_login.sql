-- People log in with their phone number. When someone changes their own number, their login moves
-- with it in the same transaction, so both always match. The password and open sessions stay.
-- Only for your own number: nobody else can change how you log in.

create function private.move_login_to_new_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  -- Must match loginEmail() in the app.
  login text := new.phone_key || '@phone.gymo.app';
begin
  if new.phone_key !~ '^959\d{7,9}$' then raise exception 'errors.phoneInvalid'; end if;
  begin
    update auth.users set email = login, updated_at = now() where id = new.auth_user_id;
    update auth.identities
       set identity_data = identity_data || jsonb_build_object('email', login), updated_at = now()
     where user_id = new.auth_user_id and provider = 'email';
  exception when unique_violation then
    raise exception 'errors.phoneHasAccount';
  end;
  return null;
end $$;
revoke execute on function private.move_login_to_new_phone() from public, anon, authenticated;

create trigger profiles_phone_login after update on public.profiles
  for each row
  when (new.phone_key is distinct from old.phone_key and old.auth_user_id = new.auth_user_id and new.auth_user_id = auth.uid())
  execute function private.move_login_to_new_phone();
