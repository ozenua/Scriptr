-- Saved notes: a bookmark list for finding notes quickly (Profile › Saved).
-- Kept apart from notes so saving doesn't touch updated_at or count as a day written.
create table if not exists public.saved_notes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, note_id)
);
create index if not exists saved_notes_user_idx on public.saved_notes (user_id, saved_at desc);

alter table public.saved_notes enable row level security;
-- Newer Supabase projects don't grant table access by default (see 20261228000003_grants.sql).
grant select, insert, delete on public.saved_notes to authenticated;

drop policy if exists "saved_notes: own rows" on public.saved_notes;
create policy "saved_notes: own rows" on public.saved_notes
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "saved_notes: save own notes" on public.saved_notes;
create policy "saved_notes: save own notes" on public.saved_notes
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (select 1 from public.notes n where n.id = note_id and n.user_id = auth.uid())
  );

drop policy if exists "saved_notes: unsave" on public.saved_notes;
create policy "saved_notes: unsave" on public.saved_notes
  for delete to authenticated using (user_id = auth.uid());
