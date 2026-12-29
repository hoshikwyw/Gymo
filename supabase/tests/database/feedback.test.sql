-- Member feedback: members send ratings, suggestions and complaints, with or without their name; only
-- the owner reads them, without the name when it was left out; the owner replies and the member is told.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Ids from seed.sql: accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri, -03 Ko Htet (members),
-- -09 Ma Hnin (front desk).
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.pushes(k text) returns text language sql security definer as $$
  select coalesce(string_agg(p.name || ' ' || coalesce(n.data->>'name', '-'), ', ' order by coalesce(n.data->>'name', ''), p.name), '') from public.notifications n
  join public.profiles p on p.id = n.profile_id where n.kind = k
$$;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

select pg_temp.as_user('02');
select lives_ok($$select public.send_feedback('praise', 5, 'The new mats are great')$$, 'Ma Thiri sends praise with 5 stars');
select pg_temp.as_user('03');
select lives_ok($$select public.send_feedback('complaint', 2, 'The showers are cold in the morning', true)$$, 'Ko Htet complains without his name');
select lives_ok($$select public.send_feedback('suggestion', null, 'Open at 5 am please')$$, 'a suggestion needs no stars');
select throws_ok($$select public.send_feedback('suggestion', null, '  ')$$, 'P0001', 'errors.invalidInput', 'stars or words are needed');
select throws_ok($$select public.send_feedback('praise', 6)$$, 'P0001', 'errors.invalidInput', 'at most 5 stars');
select throws_ok($$insert into public.feedback (gym_id, member_id, text) values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 'x')$$,
  '42501', null, 'feedback is sent only through the function');
select lives_ok($$select public.send_feedback('praise', 4), public.send_feedback('praise', 4), public.send_feedback('praise', 4)$$, 'three more');
select throws_ok($$select public.send_feedback('praise', 4)$$, 'P0001', 'errors.tooMuchFeedback', 'at most 5 a day');
select is((select count(*)::int from public.feedback), 5, 'a member sees only their own feedback');

select is(pg_temp.pushes('feedbackNew'), 'Ko Zaw , Ko Zaw Ko Htet, Ko Zaw Ko Htet, Ko Zaw Ko Htet, Ko Zaw Ko Htet, Ko Zaw Ma Thiri',
  'the owner is told each time, without the name when it was left out');

select pg_temp.as_user('09');
select throws_ok($$select * from public.gym_feedback()$$, 'P0001', 'errors.notAllowed', 'the front desk cannot read feedback');
select throws_ok($$select public.send_feedback('praise', 5)$$, 'P0001', 'errors.notAllowed', 'nor send it');

select pg_temp.as_user('01');
select results_eq($$select coalesce(member_name, 'anonymous') from public.gym_feedback() where kind <> 'praise' or rating = 5 order by text$$,
  array['Ko Htet', 'Ma Thiri', 'anonymous'], 'the owner reads them: the complaint without a name');
select ok((select member_id is null from public.gym_feedback() where kind = 'complaint'), 'nor the member''s id');
select lives_ok($$select public.reply_feedback((select id from public.gym_feedback() where kind = 'complaint'), 'Fixed the heater, sorry!')$$,
  'the owner replies to the complaint');

select pg_temp.as_user('03');
select is((select reply from public.feedback where kind = 'complaint'), 'Fixed the heater, sorry!', 'Ko Htet sees the reply');
select is((select count(*)::int from public.notifications where kind = 'feedbackReply'), 1, 'and is told');

select * from finish();
rollback;
