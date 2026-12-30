-- Who did what: what the owner and front desk do to money, days and members is logged with who did it;
-- the front desk's risky actions are flagged and the owner gets a push; members' own actions and the
-- system's are not logged; only the owner reads the log; the next shift sees the last cash note.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- Ids from seed.sql: accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (paid up), -03 Ko Htet (3 days
-- left), -09 Ma Hnin (front desk). Su Myat (profile -05) has no login.
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.member(n text) returns uuid language sql as $$ select ('20000000-0000-4000-8000-0000000000' || n)::uuid $$;
create function pg_temp.price() returns integer language sql security definer as $$
  select private.gym_price('10000000-0000-4000-8000-000000000001', 1)
$$;
-- The newest entry of a kind: who, about whom, how much, flagged, and the details asked for.
create function pg_temp.last(k text, keys text[] default '{}') returns text language sql security definer as $$
  select actor_name || ' | ' || member_name || ' | ' || coalesce(amount::text, '-') || ' | ' || flagged
         || coalesce(' | ' || (select string_agg(x || '=' || coalesce(detail ->> x, '-'), ' ' order by x) from unnest(keys) x), '')
  from public.activity_log where kind = k order by logged_at desc limit 1
$$;
create function pg_temp.logged() returns integer language sql security definer as $$ select count(*)::integer from public.activity_log $$;
create function pg_temp.pushes() returns text language sql security definer as $$
  select coalesce(string_agg(p.name || ':' || (n.data ->> 'name') || ':' || (n.data ->> 'what'), ', ' order by n.created_at, n.data ->> 'what'), '')
  from public.notifications n join public.profiles p on p.id = n.profile_id where n.kind = 'deskCheck'
$$;
grant execute on all functions in schema pg_temp to public;

-- The system (no one signed in) adds a shop sale: nothing is logged.
insert into public.sales (gym_id, branch_id, method, total)
  values ('10000000-0000-4000-8000-000000000001', private.first_branch('10000000-0000-4000-8000-000000000001'), 'cash', 3000);
select is(pg_temp.logged(), 0, 'what the system does is not logged');
set local role authenticated;

-- ---------------------------------------------------------------- payments
select pg_temp.as_user('09');
select lives_ok(format($$select public.renew_membership(%L, 1, %s, 'cash')$$, pg_temp.member('03'), pg_temp.price()), 'the desk renews at the price');
select is(pg_temp.last('payment', '{months,method,price}'), format('Ma Hnin | Ko Htet | %s | false | method=cash months=1 price=-', pg_temp.price()),
  'logged with who did it, and not flagged');
select lives_ok(format($$select public.renew_membership(%L, 1, %s, 'cash', allow_repeat => true)$$, pg_temp.member('03'), pg_temp.price() - 10000),
  'the desk renews for 10,000 Ks less');
select is(pg_temp.last('payment', '{price}'), format('Ma Hnin | Ko Htet | %s | true | price=%s', pg_temp.price() - 10000, pg_temp.price()),
  'flagged, with the real price');
select is(pg_temp.pushes(), 'Ko Zaw:Ma Hnin:lowPrice', 'the owner is told');

select pg_temp.as_user('01');
select lives_ok(format($$select public.renew_membership(%L, 1, %s, 'cash', allow_repeat => true)$$, pg_temp.member('03'), pg_temp.price() - 10000),
  'the owner gives the same lower price');
select is(pg_temp.last('payment') || ' / ' || pg_temp.pushes(), format('Ko Zaw | Ko Htet | %s | false / Ko Zaw:Ma Hnin:lowPrice', pg_temp.price() - 10000),
  'logged, but the owner is not warned about their own');

-- ---------------------------------------------------------------- members
select pg_temp.as_user('02');
update public.profiles set name = 'Ma Thiri Aung' where id = pg_temp.member('02');
select is((select count(*)::integer from public.activity_log), 0, 'a member changing her own name is not logged (and members cannot read the log)');

select pg_temp.as_user('09');
update public.profiles set phone = '09 420 999 888' where id = pg_temp.member('03');
select is(pg_temp.last('memberEdited', '{newPhone,oldPhone}'), 'Ma Hnin | Ko Htet | - | true | newPhone=09 420 999 888 oldPhone=09 420 333 444',
  'the desk changing a phone (the login) is flagged, old and new');
select lives_ok(format($$select public.pause_membership(%L, 7, 'travel')$$, pg_temp.member('02')), 'the desk pauses Ma Thiri');
select lives_ok(format($$select public.resume_membership(%L)$$, pg_temp.member('02')), 'and starts it again');
select is(pg_temp.last('pause', '{days,reason}') || ' / ' || pg_temp.last('resume', '{days}'),
  'Ma Hnin | Ma Thiri Aung | - | false | days=7 reason=travel / Ma Hnin | Ma Thiri Aung | - | false | days=7', 'free days are logged');
select lives_ok(format($$select public.reset_member_password(%L)$$, pg_temp.member('02')), 'the desk resets her password');

-- ---------------------------------------------------------------- the shop and the cash
select lives_ok($$select public.undo_sale((select id from public.sales limit 1))$$, 'the desk undoes the shop sale');
select is(pg_temp.last('saleUndone', '{method}'), 'Ma Hnin |  | 3000 | true | method=cash', 'flagged');
select lives_ok($$select public.close_cash(null, 0, 0, '[]', 'Printer is out of paper')$$, 'the desk counts nothing in the drawer');
select is(pg_temp.last('cashClose', '{difference}') || ' / ' || pg_temp.pushes(),
  format('Ma Hnin |  | 0 | true | difference=-%s / Ko Zaw:Ma Hnin:lowPrice, Ko Zaw:Ma Hnin:memberEdited, Ko Zaw:Ma Hnin:saleUndone',
    pg_temp.price() * 2 - 20000 + pg_temp.price()),
  'a short count is flagged without a second push (the cash sends its own)');

-- ---------------------------------------------------------------- reading it
select is((select count(*)::integer from public.activity_log) || ' / ' || (public.cash_drawer() ->> 'last_note'),
  '0 / Printer is out of paper', 'the desk cannot read the log, and the next shift sees the note');

select pg_temp.as_user('01');
select is((select string_agg(kind, ' ' order by logged_at) from public.activity_log),
  'payment payment payment memberEdited pause resume passwordReset saleUndone cashClose', 'the owner reads everything, in order');
delete from public.profiles where id = pg_temp.member('05');
select is(pg_temp.last('memberRemoved', '{payments,phone}'), 'Ko Zaw | Su Myat | 50000 | false | payments=1 phone=09 960 777 888',
  'removing a member keeps her name and what she had paid');

select * from finish();
rollback;
