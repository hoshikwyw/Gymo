-- Live updates: the app listens for changes to these tables and refreshes the matching screens
-- (community feed, announcements, check-ins on the owner's dashboard).
--
-- Realtime applies each table's row level security to inserts and updates, so people only hear
-- about rows they could read anyway. Delete events are not filtered by policies, but they carry
-- only the deleted row's id, never its content.
alter publication supabase_realtime add table
  public.posts,
  public.comments,
  public.post_likes,
  public.announcements,
  public.check_ins;
