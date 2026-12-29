-- Leads and enquiries: the owner and front desk write down people who asked, follow them up and mark
-- them; a new member with a lead's phone marks it joined; members cannot see leads; the morning push
-- tells the owner and desk how many follow-ups are due.
-- Run with `npm run db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Ids from seed.sql: gym 10000000-…-01; accounts 30000000-…-01 Ko Zaw (owner), -02 Ma Thiri (member,
-- 09 250 111 222), -09 Ma Hnin (front desk).
create function pg_temp.as_user(n text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '30000000-0000-4000-8000-0000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.today() returns date language sql security definer as $$
  select private.gym_today('10000000-0000-4000-8000-000000000001')
$$;
create function pg_temp.lead(n text) returns public.leads language sql security definer as $$
  select * from public.leads where name = n
$$;
create function pg_temp.followups() returns text language sql security definer as $$
  select coalesce(string_agg(p.name || ' ' || (n.data->>'count'), ', ' order by p.name), '') from public.notifications n
  join public.profiles p on p.id = n.profile_id where n.kind = 'leadsDue'
$$;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;

select pg_temp.as_user('02');
select throws_ok($$select public.save_lead(null, 'Ko Min', '09 777 000 111')$$, 'P0001', 'errors.notAllowed', 'members cannot add leads');

-- The desk writes down two people who asked.
select pg_temp.as_user('09');
select lives_ok($$select public.save_lead(null, 'Ko Min', '09 777 000 111', 'facebook', 'Asked about the student price', pg_temp.today())$$,
  'the desk adds a lead from Facebook, to follow up today');
select lives_ok($$select public.save_lead(null, 'Ma Aye', '+95 9 888 000 222', 'walkin', '', pg_temp.today() + 3)$$, 'and a walk-in for in 3 days');
select is((pg_temp.lead('Ko Min')).status, 'new', 'a new lead is new');
select ok((pg_temp.lead('Ko Min')).branch_id is not null, 'it is at the desk''s branch');
select throws_ok($$select public.save_lead(null, 'Thiri again', '09250111222')$$, 'P0001', 'errors.leadIsMember', 'a member''s phone is refused');
select throws_ok($$select public.save_lead(null, '', '09 777 000 333')$$, 'P0001', 'errors.invalidInput', 'a name is needed');
select throws_ok($$insert into public.leads (name) values ('Direct')$$, '42501', null, 'leads are written only through the functions');

-- The morning push: both leads count for nobody yet except Ko Min (due today).
reset role;
select private.queue_lead_followups();
set local role authenticated;
select is(pg_temp.followups(), 'Ko Zaw 1, Ma Hnin 1', 'the owner and desk hear 1 follow-up is due');

-- Ko Min is called: contacted, follow up in a week.
select lives_ok($$select public.set_lead_status((pg_temp.lead('Ko Min')).id, 'contacted', pg_temp.today() + 7)$$, 'the desk calls Ko Min');
select ok((pg_temp.lead('Ko Min')).status = 'contacted' and (pg_temp.lead('Ko Min')).follow_up = pg_temp.today() + 7
  and (pg_temp.lead('Ko Min')).contacted_at is not null, 'contacted, next follow-up in a week');
select throws_ok($$select public.set_lead_status((pg_temp.lead('Ko Min')).id, 'joined')$$, 'P0001', 'errors.invalidInput', 'joined is not set by hand');

-- Ma Aye joins: the desk adds her as a member with her number written another way.
insert into public.profiles (gym_id, role, name, phone) values ('10000000-0000-4000-8000-000000000001', 'member', 'Ma Aye', '09888000222');
select ok((pg_temp.lead('Ma Aye')).status = 'joined' and (pg_temp.lead('Ma Aye')).member_id is not null
  and (pg_temp.lead('Ma Aye')).follow_up is null, 'a new member with the lead''s phone: the lead joined');

-- Ko Min says no.
select lives_ok($$select public.set_lead_status((pg_temp.lead('Ko Min')).id, 'lost')$$, 'Ko Min is not interested');
select ok((pg_temp.lead('Ko Min')).follow_up is null and (pg_temp.lead('Ko Min')).closed_at is not null, 'no more follow-ups');

select pg_temp.as_user('02');
select is((select count(*)::int from public.leads), 0, 'members see no leads');

select pg_temp.as_user('01');
select is((select count(*)::int from public.leads where name in ('Ko Min', 'Ma Aye')), 2, 'the owner sees them');
select lives_ok($$select public.remove_lead((pg_temp.lead('Ko Min')).id)$$, 'and can delete one');

select * from finish();
rollback;
