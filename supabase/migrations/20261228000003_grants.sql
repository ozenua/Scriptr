-- Table access for signed-in users. Newer Supabase projects don't grant this
-- automatically. Row-level security (migration 1) still limits every user to
-- their own rows; logged-out visitors (anon) get nothing.

grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.profiles,
  public.user_preferences,
  public.series,
  public.notes,
  public.scripture_references,
  public.note_scriptures,
  public.topics,
  public.note_topics,
  public.activity_logs
to authenticated;

grant select on public.scripture_library, public.topic_stats to authenticated;

grant usage, select on all sequences in schema public to authenticated;

grant execute on function public.search_notes to authenticated;
grant execute on function public.merge_topics to authenticated;
grant execute on function public.user_local_date to authenticated;
