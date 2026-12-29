-- Profile pictures: a library face or a photo in the gym's folder; set by yourself, the owner, or the
-- front desk for members; seen by everyone in the gym through list_gym_people().
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri, -03 Ko Htet
-- (members), -09 Ma Hnin (front desk); profiles 20000000-…-same.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.avatar(n text) returns text language sql security definer as $$
  select avatar from public.profiles where id = ('20000000-0000-4000-8000-0000000000' || n)::uuid
$$;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

select pg_temp.as_user('02');
select lives_ok($$update public.profiles set avatar = 'face:doodles/winking:#FA167F' where id = '20000000-0000-4000-8000-000000000002'$$,
  'Ma Thiri picks a face from the library');
select is(pg_temp.avatar('02'), 'face:doodles/winking:#FA167F', 'it is saved');
select throws_ok($$update public.profiles set avatar = 'face:doodles/winking:red' where id = '20000000-0000-4000-8000-000000000002'$$,
  '23514', null, 'a face needs a color like #RRGGBB');
select throws_ok($$update public.profiles set avatar = 'photo:10000000-0000-4000-8000-0000000000ff/20000000-0000-4000-8000-000000000002/avatar/11111111-2222-4333-8444-555555555555.jpg'
  where id = '20000000-0000-4000-8000-000000000002'$$, '23514', null, 'a photo must be in her own gym''s folder');
select lives_ok($$update public.profiles set avatar = 'photo:10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002/avatar/11111111-2222-4333-8444-555555555555.jpg'
  where id = '20000000-0000-4000-8000-000000000002'$$, 'she uploads a photo instead');
select lives_ok($$update public.profiles set avatar = 'face:blocks/sunny-grin:#108DFB' where id = '20000000-0000-4000-8000-000000000003'$$,
  'she tries to change Ko Htet''s picture');
select is(pg_temp.avatar('03'), null, 'but it does not change');

select pg_temp.as_user('09');
select lives_ok($$update public.profiles set avatar = 'photo:10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/avatar/66666666-7777-4888-9999-000000000000.jpg'
  where id = '20000000-0000-4000-8000-000000000003'$$, 'the front desk takes Ko Htet''s photo at the counter');
select lives_ok($$update public.profiles set avatar = 'face:blocks/sunny-grin:#108DFB' where id = '20000000-0000-4000-8000-000000000001'$$,
  'the front desk tries to change the owner''s picture (it does not change)');

select pg_temp.as_user('02');
select results_eq($$select coalesce(avatar, '-') from public.list_gym_people() where id in ('20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003') order by name$$,
  array['photo:10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000009/avatar/66666666-7777-4888-9999-000000000000.jpg', '-'],
  'members see Ko Htet''s new photo (and the owner''s picture is unchanged) in the gym''s people');

select * from finish();
rollback;
