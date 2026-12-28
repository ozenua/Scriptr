-- Milestone 3: audio mode (PRD 12). Recordings belong to a note and are stored
-- as standalone segments (about 10 minutes each) in a private Storage bucket,
-- so a long sermon uploads and transcribes piece by piece and an interruption
-- loses at most one segment's upload, never the note.

create table public.audio_recordings (
  id uuid primary key,                         -- generated on the device, so recording works offline
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  status text not null default 'recording' check (status in ('recording', 'ready')),
  mime_type text not null,
  duration_ms integer not null default 0,
  started_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index audio_recordings_note_idx on public.audio_recordings (note_id, started_at);

create table public.audio_segments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recording_id uuid not null references public.audio_recordings(id) on delete cascade,
  idx integer not null check (idx >= 0),
  storage_path text not null unique check (storage_path like (user_id::text || '/%')),
  duration_ms integer not null default 0,
  size_bytes bigint not null default 0,
  transcript text,                             -- this segment's transcription, once done
  created_at timestamptz not null default now(),
  unique (recording_id, idx)
);

-- One transcript per recording (PRD 19). Editable; never written into the note
-- unless the user chooses to insert it.
create table public.transcripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recording_id uuid not null unique references public.audio_recordings(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'processing', 'ready', 'failed')),
  content text not null default '',
  edited boolean not null default false,
  segments_done integer not null default 0,
  segments_total integer not null default 0,
  model text,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger audio_recordings_updated_at before update on public.audio_recordings
  for each row execute function public.set_updated_at();
create trigger transcripts_updated_at before update on public.transcripts
  for each row execute function public.set_updated_at();

alter table public.audio_recordings enable row level security;
alter table public.audio_segments enable row level security;
alter table public.transcripts enable row level security;

create policy "own recordings" on public.audio_recordings
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.notes n where n.id = note_id and n.user_id = auth.uid()));

create policy "own segments" on public.audio_segments
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.audio_recordings r where r.id = recording_id and r.user_id = auth.uid()));

create policy "own transcripts" on public.transcripts
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.audio_recordings r where r.id = recording_id and r.user_id = auth.uid()));

grant select, insert, update, delete on public.audio_recordings, public.audio_segments, public.transcripts to authenticated;

-- Private bucket: no public URLs (PRD 17). Files live under <user id>/<recording id>/.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recordings', 'recordings', false, 26214400, array['audio/*'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "read own recordings" on storage.objects for select to authenticated
  using (bucket_id = 'recordings' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "upload own recordings" on storage.objects for insert to authenticated
  with check (bucket_id = 'recordings' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "replace own recordings" on storage.objects for update to authenticated
  using (bucket_id = 'recordings' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own recordings" on storage.objects for delete to authenticated
  using (bucket_id = 'recordings' and (storage.foldername(name))[1] = auth.uid()::text);
