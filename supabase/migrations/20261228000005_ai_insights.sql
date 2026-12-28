-- Milestone 2: AI insights. Stored apart from notes (PRD 13.5); one row per
-- user + scope + target, overwritten on regenerate.

create table public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  scope text not null check (scope in ('note_summary', 'note_topics', 'series', 'topic')),
  target_id uuid not null,                     -- note, series or topic id
  status text not null default 'running' check (status in ('running', 'ready', 'failed')),
  content jsonb,                               -- the structured result (shape depends on scope)
  source_note_ids uuid[] not null default '{}',-- notes the result was generated from
  source_hash text,                            -- hash of the input; differs => "notes changed since"
  model text,
  error text,
  auto boolean not null default false,         -- started automatically rather than by the user
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, scope, target_id)
);
create index ai_insights_target_idx on public.ai_insights (target_id);

create trigger ai_insights_updated_at before update on public.ai_insights
  for each row execute function public.set_updated_at();

-- One row per model call, for the per-user daily limit (PRD 13.5 "reasonable limits").
create table public.ai_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  scope text not null,
  target_id uuid not null,
  created_at timestamptz not null default now()
);
create index ai_runs_user_day_idx on public.ai_runs (user_id, created_at desc);

alter table public.ai_insights enable row level security;
alter table public.ai_runs enable row level security;

create policy "own insights" on public.ai_insights
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own runs: read" on public.ai_runs
  for select using (user_id = auth.uid());
create policy "own runs: insert" on public.ai_runs
  for insert with check (user_id = auth.uid());

grant select, insert, update, delete on public.ai_insights to authenticated;
grant select, insert on public.ai_runs to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Insights point at notes, series or topics without a foreign key, so remove them
-- when their target is deleted.
create or replace function public.delete_target_insights() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  delete from public.ai_insights where target_id = old.id;
  return old;
end $$;

create trigger notes_delete_insights after delete on public.notes
  for each row execute function public.delete_target_insights();
create trigger series_delete_insights after delete on public.series
  for each row execute function public.delete_target_insights();
create trigger topics_delete_insights after delete on public.topics
  for each row execute function public.delete_target_insights();
