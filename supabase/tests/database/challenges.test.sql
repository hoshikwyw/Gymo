-- Challenges and badges: the owner sets a challenge, members are told; the check-in that reaches the
-- goal (days, not check-ins) gives the badge once, with a notification; a challenge that already
-- started gives badges at once; badges of members off the leaderboard are hidden from other members.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Ids from seed.sql: gym 10000000-…-01 (Asia/Yangon); accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri,
-- -03 Ko Htet (members), -09 Ma Hnin (front desk). The first challenge is in the future, away from the
-- seed's visits.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.today() returns date language sql security definer as $$
  select private.gym_today('10000000-0000-4000-8000-000000000001')
$$;
create function pg_temp.visit(days integer) returns void language sql security definer as $$
  insert into public.check_ins (gym_id, member_id, at)
  values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002',
          ((pg_temp.today() + days)::timestamp + interval '18 hours') at time zone 'Asia/Yangon')
$$;
create function pg_temp.badges(t text) returns integer language sql security definer as $$
  select count(*)::integer from public.challenge_badges b join public.challenges c on c.id = b.challenge_id where c.title = t
$$;
create function pg_temp.pushes(k text) returns text language sql security definer as $$
  select coalesce(string_agg(p.name, ', ' order by p.name), '') from public.notifications n
  join public.profiles p on p.id = n.profile_id where n.kind = k
$$;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

select pg_temp.as_user('02');
select throws_ok($$select public.add_challenge('Mine', 3, pg_temp.today(), pg_temp.today() + 10)$$, 'P0001', 'errors.notAllowed', 'only the owner sets challenges');

select pg_temp.as_user('01');
select lives_ok($$select public.add_challenge('Come 3 days', 3, pg_temp.today() + 30, pg_temp.today() + 40, 'flame')$$, 'the owner sets a challenge');
select throws_ok($$select public.add_challenge('Too many', 20, pg_temp.today(), pg_temp.today() + 4)$$, 'P0001', 'errors.invalidInput', 'the goal fits in the days');
select throws_ok($$select public.add_challenge('Odd', 3, pg_temp.today(), pg_temp.today() + 10, 'rocket')$$, 'P0001', 'errors.invalidInput', 'a known badge');
select is(pg_temp.pushes('challengeNew'), 'Aung Paing, Ko Htet, Ma Thiri', 'members with the app are told');

-- Ma Thiri comes on day 30 (twice), 31, then 33.
select pg_temp.visit(30), pg_temp.visit(30), pg_temp.visit(31);
select is(pg_temp.badges('Come 3 days'), 0, 'two days, three check-ins: no badge yet');
select pg_temp.visit(33);
select is(pg_temp.badges('Come 3 days'), 1, 'the third day gives the badge');
select is(pg_temp.pushes('badgeEarned'), 'Ma Thiri', 'and she is told');
select pg_temp.visit(34);
select ok(pg_temp.badges('Come 3 days') = 1 and pg_temp.pushes('badgeEarned') = 'Ma Thiri', 'a fourth day gives nothing more');

-- A challenge that started five days ago: whoever came in that time has the badge at once.
select lives_ok($$select public.add_challenge('Any visit', 1, pg_temp.today() - 5, pg_temp.today())$$, 'a challenge that already started');
reset role;
select is(pg_temp.badges('Any visit'), (
  select count(distinct x.member_id)::integer from public.check_ins x join public.profiles p on p.id = x.member_id
  where x.gym_id = '10000000-0000-4000-8000-000000000001' and p.role = 'member'
    and (x.at at time zone 'Asia/Yangon')::date between pg_temp.today() - 5 and pg_temp.today()), 'members who came get the badge at once');
set local role authenticated;

select pg_temp.as_user('03');
select is((select count(*)::int from public.challenge_badges b join public.challenges c on c.id = b.challenge_id where c.title = 'Come 3 days'), 1,
  'other members see Ma Thiri''s badge');
reset role;
update public.profiles set hide_from_leaderboard = true where id = '20000000-0000-4000-8000-000000000002';
set local role authenticated;
select is((select count(*)::int from public.challenge_badges b join public.challenges c on c.id = b.challenge_id where c.title = 'Come 3 days'), 0,
  'not when she keeps her name off the leaderboard');
select pg_temp.as_user('09');
select is((select count(*)::int from public.challenge_badges b join public.challenges c on c.id = b.challenge_id where c.title = 'Come 3 days'), 1,
  'the front desk still does');

select pg_temp.as_user('01');
select ok(public.remove_challenge((select id from public.challenges where title = 'Come 3 days')) is not null and pg_temp.badges('Come 3 days') = 0,
  'the owner removes a challenge, with its badges');

select * from finish();
rollback;
