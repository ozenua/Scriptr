-- Scriptr — Bible Study & Sermon Journal
-- Milestone 1 schema: profiles, preferences, notes, series, topics, scriptures, activity.
-- Every user-owned table carries user_id and is protected by row-level security.

create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles & preferences
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  default_bible_version text,              -- API.Bible bible id; null = server default
  scripture_display_mode text not null default 'hidden'
    check (scripture_display_mode in ('hidden', 'compact', 'full')),
  scripture_popup text not null default 'popover'
    check (scripture_popup in ('popover', 'panel')),
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  editor_preferences jsonb not null default '{"fontSize":"md","lineSpacing":"relaxed","defaultNoteType":"sermon"}',
  audio_preferences jsonb not null default '{}',
  ai_preferences jsonb not null default '{"autoTopics":true,"autoSummaries":false}',
  timezone text not null default 'UTC',
  updated_at timestamptz not null default now()
);
create trigger prefs_updated before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- Create profile + preferences when a user signs up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), new.email);
  insert into public.user_preferences (user_id, timezone)
  values (new.id, coalesce(new.raw_user_meta_data->>'timezone', 'UTC'));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profile email in sync when it changes in auth.
create or replace function public.handle_user_email_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- Series
-- ---------------------------------------------------------------------------
create table public.series (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text,
  cover_image text,
  start_date date,
  end_date date,
  last_accessed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index series_user_idx on public.series (user_id, updated_at desc);
create trigger series_updated before update on public.series
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Notes
-- A note belongs to zero or one series in this release, so the relation lives
-- on the note (series_id + series_position) instead of a join table.
-- ---------------------------------------------------------------------------
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  note_type text not null check (note_type in ('sermon', 'study')),
  title text not null default '',
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}',
  content_text text not null default '',
  minister_name text,
  location text,
  study_topic text,
  primary_scripture text,                  -- ref key, e.g. "ROM.8.28"
  note_date date not null default current_date,
  series_id uuid references public.series(id) on delete set null,
  series_position integer,
  revision integer not null default 1,     -- optimistic concurrency for autosave/conflicts
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(minister_name, '') || ' ' || coalesce(study_topic, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(content_text, '')), 'C')
  ) stored
);
create index notes_user_updated_idx on public.notes (user_id, updated_at desc) where deleted_at is null;
create index notes_user_date_idx on public.notes (user_id, note_date desc);
create index notes_series_idx on public.notes (series_id, series_position);
create index notes_search_idx on public.notes using gin (search);
create index notes_minister_trgm on public.notes using gin (minister_name gin_trgm_ops);
create trigger notes_updated before update on public.notes
  for each row execute function public.set_updated_at();

-- A series may only contain the owner's notes.
create or replace function public.check_note_series_owner() returns trigger
language plpgsql as $$
begin
  if new.series_id is not null and not exists (
    select 1 from public.series s where s.id = new.series_id and s.user_id = new.user_id
  ) then
    raise exception 'series not found';
  end if;
  return new;
end $$;
create trigger notes_series_owner before insert or update of series_id on public.notes
  for each row execute function public.check_note_series_owner();

-- ---------------------------------------------------------------------------
-- Scriptures
-- ---------------------------------------------------------------------------
create table public.scripture_references (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ref_key text not null,                   -- canonical / API.Bible passage id, e.g. "JHN.3.16-JHN.3.18"
  book text not null,                      -- USFM code
  chapter integer not null,
  start_verse integer,
  end_chapter integer not null,
  end_verse integer,
  created_at timestamptz not null default now(),
  unique (user_id, ref_key)
);
create index scripture_refs_book_idx on public.scripture_references (user_id, book, chapter);

create table public.note_scriptures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  scripture_reference_id uuid not null references public.scripture_references(id) on delete cascade,
  -- auto: found by detection; manual: added by the user;
  -- removed: user rejected a detection (kept so rescans don't re-add it)
  source_type text not null check (source_type in ('auto', 'manual', 'removed')),
  source_position integer,
  created_at timestamptz not null default now(),
  unique (note_id, scripture_reference_id)
);
create index note_scriptures_ref_idx on public.note_scriptures (scripture_reference_id);

-- ---------------------------------------------------------------------------
-- Topics
-- ---------------------------------------------------------------------------
create table public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index topics_user_name_uq on public.topics (user_id, lower(trim(name)));
create trigger topics_updated before update on public.topics
  for each row execute function public.set_updated_at();

create table public.note_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  source_type text not null default 'manual' check (source_type in ('manual', 'ai')),
  created_at timestamptz not null default now(),
  unique (note_id, topic_id)
);
create index note_topics_topic_idx on public.note_topics (topic_id);

-- Merge topic `source` into `target`, then delete `source`.
create or replace function public.merge_topics(source uuid, target uuid) returns void
language plpgsql security invoker as $$
begin
  if source = target then return; end if;
  if not exists (select 1 from public.topics where id = target and user_id = auth.uid())
     or not exists (select 1 from public.topics where id = source and user_id = auth.uid()) then
    raise exception 'topic not found';
  end if;
  insert into public.note_topics (user_id, note_id, topic_id, source_type)
    select user_id, note_id, target, source_type from public.note_topics where topic_id = source
    on conflict (note_id, topic_id) do nothing;
  delete from public.topics where id = source;
end $$;

-- ---------------------------------------------------------------------------
-- Activity (timeline). One row per (note, type, day) so autosave can't inflate it.
-- ---------------------------------------------------------------------------
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note_id uuid references public.notes(id) on delete cascade,
  note_type text not null check (note_type in ('sermon', 'study')),
  activity_type text not null check (activity_type in ('created', 'updated', 'completed')),
  activity_date date not null,
  created_at timestamptz not null default now(),
  unique (note_id, activity_type, activity_date)
);
create index activity_user_date_idx on public.activity_logs (user_id, activity_date);

create or replace function public.user_local_date(uid uuid) returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce(
    (select timezone from public.user_preferences where user_id = uid), 'UTC'))::date
$$;

create or replace function public.log_note_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  today date := public.user_local_date(new.user_id);
begin
  if tg_op = 'INSERT' then
    insert into public.activity_logs (user_id, note_id, note_type, activity_type, activity_date)
    values (new.user_id, new.id, new.note_type, 'created', today)
    on conflict do nothing;
  elsif new.deleted_at is null
    and (new.content_text is distinct from old.content_text or new.title is distinct from old.title)
    -- "meaningful": not on the day it was created, and at least a few characters changed
    and abs(length(new.content_text) - length(old.content_text)) + (case when new.title is distinct from old.title then 10 else 0 end) >= 10
    and not exists (select 1 from public.activity_logs
                    where note_id = new.id and activity_type = 'created' and activity_date = today) then
    insert into public.activity_logs (user_id, note_id, note_type, activity_type, activity_date)
    values (new.user_id, new.id, new.note_type, 'updated', today)
    on conflict do nothing;
  end if;
  return new;
end $$;

create trigger notes_activity after insert or update on public.notes
  for each row execute function public.log_note_activity();

-- ---------------------------------------------------------------------------
-- Account deletion: removes the auth user; every table cascades.
-- ---------------------------------------------------------------------------
create or replace function public.delete_own_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

-- Trash retention: hard-delete notes soft-deleted more than 30 days ago.
-- Schedule with pg_cron:  select cron.schedule('purge-trash', '0 3 * * *', 'select public.purge_trash()');
create or replace function public.purge_trash() returns void
language sql security definer set search_path = public as $$
  delete from public.notes where deleted_at < now() - interval '30 days';
$$;
revoke all on function public.purge_trash() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.series enable row level security;
alter table public.notes enable row level security;
alter table public.scripture_references enable row level security;
alter table public.note_scriptures enable row level security;
alter table public.topics enable row level security;
alter table public.note_topics enable row level security;
alter table public.activity_logs enable row level security;

create policy "own profile" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());
create policy "own prefs" on public.user_preferences
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own series" on public.series
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own notes" on public.notes
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own scripture refs" on public.scripture_references
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own topics" on public.topics
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own activity (read)" on public.activity_logs
  for select using (user_id = auth.uid());

-- Join tables: the row and both ends must belong to the caller.
create policy "own note scriptures" on public.note_scriptures
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.notes n where n.id = note_id and n.user_id = auth.uid())
    and exists (select 1 from public.scripture_references s where s.id = scripture_reference_id and s.user_id = auth.uid())
  );
create policy "own note topics" on public.note_topics
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.notes n where n.id = note_id and n.user_id = auth.uid())
    and exists (select 1 from public.topics t where t.id = topic_id and t.user_id = auth.uid())
  );
