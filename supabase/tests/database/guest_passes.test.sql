-- Free guest visits: off until the owner sets passes a month; a paid-up member invites a friend (not a
-- member, a real phone), up to the monthly number; cancelling frees the pass; the front desk lets the
-- friend in once, which tells the member and saves the friend as an enquiry; other members cannot see
-- someone's guests. Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Ids from seed.sql: accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (paid up), -03 Ko Htet (paid up),
-- -04 Aung Paing (expired), -09 Ma Hnin (front desk). Su Myat (09 960 777 888) is a member.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.today() returns date language sql security definer as $$
  select private.gym_today('10000000-0000-4000-8000-000000000001')
$$;
create function pg_temp.pass(friend text) returns uuid language sql security definer as $$
  select id from public.guest_passes where name = friend
$$;
create function pg_temp.lead_of(friend text) returns text language sql security definer as $$
  select l.source || ' ' || l.status || ' ' || p.name || ' ' || (l.follow_up - private.gym_today(l.gym_id))
  from public.leads l join public.profiles p on p.id = l.guest_of where l.name = friend
$$;
create function pg_temp.pushes(k text) returns text language sql security definer as $$
  select coalesce(string_agg(p.name || ':' || (n.data ->> 'name'), ', ' order by p.name), '') from public.notifications n
  join public.profiles p on p.id = n.profile_id where n.kind = k
$$;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

select pg_temp.as_user('02');
select throws_ok($$select public.invite_guest('Ko Min', '09 777 111 222')$$, 'P0001', 'errors.noGuestPasses', 'off until the owner turns it on');
select throws_ok($$select public.set_guest_passes(2)$$, 'P0001', 'errors.notAllowed', 'only the owner sets the number');

select pg_temp.as_user('01');
select throws_ok($$select public.set_guest_passes(11)$$, 'P0001', 'errors.invalidInput', 'at most 10 a month');
select is((select guest_passes from public.set_guest_passes(2)), 2, 'the owner gives 2 a month');

select pg_temp.as_user('02');
select throws_ok($$select public.invite_guest('Su Myat', '09 960 777 888')$$, 'P0001', 'errors.guestIsMember', 'not someone who is a member already');
select throws_ok($$select public.invite_guest('Ko Min', '12345')$$, 'P0001', 'errors.phoneInvalid', 'a Myanmar mobile number');
select is((select expires_on - pg_temp.today() from public.invite_guest('Ko Min', '09 777 111 222')), 6, 'a pass for a week');
select lives_ok($$select public.invite_guest('Ma Su', '09 777 333 444')$$, 'a second friend');
select throws_ok($$select public.invite_guest('Zaw Zaw', '09 777 555 666')$$, 'P0001', 'errors.noGuestPassesLeft', 'two a month');
select lives_ok($$select public.cancel_guest(pg_temp.pass('Ma Su'))$$, 'she takes one back');
select lives_ok($$select public.invite_guest('Zaw Zaw', '09 777 555 666')$$, 'and the pass is free again');

select pg_temp.as_user('04');
select throws_ok($$select public.invite_guest('Hla Hla', '09 777 888 999')$$, 'P0001', 'errors.expired', 'an expired membership has no passes');

select pg_temp.as_user('03');
select is((select count(*)::integer from public.guest_passes), 0, 'other members do not see her guests');
select throws_ok($$select public.use_guest(pg_temp.pass('Ko Min'))$$, 'P0001', 'errors.notAllowed', 'members cannot let guests in');

select pg_temp.as_user('09');
select is((select count(*)::integer from public.guest_passes), 2, 'the desk sees the passes');
select lives_ok($$select public.use_guest(pg_temp.pass('Ko Min'))$$, 'the desk lets Ko Min in');
select throws_ok($$select public.use_guest(pg_temp.pass('Ko Min'))$$, 'P0001', 'errors.guestPassUsed', 'once');
select is(pg_temp.lead_of('Ko Min') || ' | ' || pg_temp.pushes('guestCame'), 'friend new Ma Thiri 1 | Ma Thiri:Ko Min',
  'he is an enquiry from a friend to call tomorrow, and Ma Thiri is told');

select * from finish();
rollback;
