-- Member feedback: members rate the gym (1 to 5 stars) and send a suggestion, complaint or praise, with
-- their name or without it. Only the owner reads feedback (a complaint may be about the front desk), and
-- feedback sent without a name comes to the owner without one. The owner replies; the member is told,
-- however they sent it.

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  kind text not null default 'suggestion' check (kind in ('suggestion', 'complaint', 'praise')),
  rating integer check (rating between 1 and 5),
  text text not null default '' check (length(text) <= 500),
  anonymous boolean not null default false,
  reply text check (length(reply) between 1 and 500),
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  check (rating is not null or length(text) > 0)
);
create index feedback_gym on public.feedback (gym_id, created_at desc);
create index feedback_member on public.feedback (member_id, created_at desc);

alter table public.feedback enable row level security;
-- A member reads their own. The owner reads the gym's through gym_feedback(), which leaves out who sent
-- feedback without a name, so there is no owner policy here.
create policy "feedback: own" on public.feedback for select to authenticated
  using (member_id = (select private.my_profile_id()));
revoke insert, update, delete on public.feedback from authenticated, anon;
create trigger feedback_locked before insert or update or delete on public.feedback
  for each row execute function private.block_locked_gym('gym_id');

/** A member sends feedback (at most 5 a day). The owner is told. */
create function public.send_feedback(kind text, rating integer default null, text text default '', anonymous boolean default false)
returns public.feedback
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  f public.feedback;
begin
  select * into me from public.profiles where auth_user_id = auth.uid();
  if not found or me.role <> 'member' then raise exception 'errors.notAllowed'; end if;
  if send_feedback.kind is null or send_feedback.kind not in ('suggestion', 'complaint', 'praise')
     or (send_feedback.rating is not null and send_feedback.rating not between 1 and 5)
     or length(coalesce(send_feedback.text, '')) > 500
     or (send_feedback.rating is null and length(trim(coalesce(send_feedback.text, ''))) = 0) then
    raise exception 'errors.invalidInput';
  end if;
  if (select count(*) from public.feedback where member_id = me.id and created_at > now() - interval '1 day') >= 5 then
    raise exception 'errors.tooMuchFeedback';
  end if;
  insert into public.feedback (gym_id, member_id, kind, rating, text, anonymous)
    values (me.gym_id, me.id, send_feedback.kind, send_feedback.rating, trim(coalesce(send_feedback.text, '')), coalesce(send_feedback.anonymous, false))
    returning * into f;
  perform private.queue_push(
    array(select id from public.profiles where gym_id = me.gym_id and role = 'owner'),
    'feedbackNew', jsonb_build_object('kind', f.kind, 'rating', f.rating,
      'name', case when f.anonymous then '' else me.name end, 'path', '/owner/dashboard/feedback'));
  return f;
end $$;

/** The owner's feedback, newest first; who sent it only when they gave their name. */
create function public.gym_feedback()
returns table (
  id uuid, kind text, rating integer, text text, anonymous boolean, member_id uuid, member_name text,
  reply text, replied_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  g uuid := private.my_gym_id();
begin
  if g is null or not private.is_gym_owner(g) then raise exception 'errors.notAllowed'; end if;
  return query
    select f.id, f.kind, f.rating, f.text, f.anonymous,
           case when f.anonymous then null else f.member_id end,
           case when f.anonymous then null else p.name end,
           f.reply, f.replied_at, f.created_at
    from public.feedback f join public.profiles p on p.id = f.member_id
    where f.gym_id = g
    order by f.created_at desc;
end $$;

/** The owner answers feedback (or changes the answer). The member is told. */
create function public.reply_feedback(feedback_id uuid, reply text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  f public.feedback;
begin
  select * into f from public.feedback x where x.id = reply_feedback.feedback_id for update;
  if not found or not private.is_gym_owner(f.gym_id) then raise exception 'errors.notAllowed'; end if;
  if reply_feedback.reply is null or length(trim(reply_feedback.reply)) not between 1 and 500 then
    raise exception 'errors.invalidInput';
  end if;
  update public.feedback set reply = trim(reply_feedback.reply), replied_at = now() where id = f.id;
  perform private.queue_push(array[f.member_id], 'feedbackReply', jsonb_build_object('path', '/member/me/feedback'));
  return f.id;
end $$;

revoke execute on function public.send_feedback(text, integer, text, boolean) from public, anon;
revoke execute on function public.gym_feedback() from public, anon;
revoke execute on function public.reply_feedback(uuid, text) from public, anon;
grant execute on function public.send_feedback(text, integer, text, boolean) to authenticated;
grant execute on function public.gym_feedback() to authenticated;
grant execute on function public.reply_feedback(uuid, text) to authenticated;
