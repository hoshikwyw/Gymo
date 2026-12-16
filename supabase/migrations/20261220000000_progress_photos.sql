-- Private progress photos: body photos a member takes to see their own change over time.
-- Only the member can see them: not other members, and not the gym owner.

create table public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade default private.my_gym_id(),
  member_id uuid not null references public.profiles on delete cascade default private.my_profile_id(),
  -- <gym id>/<member id>/private/<uuid>.jpg in the photos bucket
  photo_path text not null unique,
  taken_at timestamptz not null default now()
);
create index progress_photos_member on public.progress_photos (member_id, taken_at desc);
create index progress_photos_gym on public.progress_photos (gym_id);

alter table public.progress_photos enable row level security;
create policy "progress photo: read own" on public.progress_photos for select to authenticated
  using (member_id = (select private.my_profile_id()));
create policy "progress photo: add own" on public.progress_photos for insert to authenticated
  with check (
    member_id = (select private.my_profile_id())
    and gym_id = (select private.my_gym_id())
    and photo_path like gym_id::text || '/' || member_id::text || '/private/%'
  );
create policy "progress photo: delete own" on public.progress_photos for delete to authenticated
  using (member_id = (select private.my_profile_id()));

-- Storage: files under <gym>/<person>/private/ are readable by that person only. Everything
-- else in the gym's folder (food and post photos) stays readable by the gym, as before.
drop policy "photos: gym reads" on storage.objects;
create policy "photos: gym reads" on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = (select private.my_gym_id())::text
    and (coalesce((storage.foldername(name))[3], '') <> 'private'
         or (storage.foldername(name))[2] = (select private.my_profile_id())::text)
  );
