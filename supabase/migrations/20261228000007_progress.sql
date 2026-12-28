-- ---------------------------------------------------------------------------
-- Personal progress: streaks, weekly goals, milestones and badges.
--
-- Badges are derived, never stored as claims: they are computed from the two
-- tables below, which only database triggers write (users can read their own
-- rows but not change them). Unlike activity_logs, these rows survive note
-- deletion, so deleting an old note never shortens a streak or takes a badge.
-- ---------------------------------------------------------------------------

-- One row per day the user showed up (wrote or meaningfully edited a note).
create table public.progress_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,                        -- the user's local date
  notes_created integer not null default 0,
  notes_updated integer not null default 0,
  sermons_created integer not null default 0,
  studies_created integer not null default 0,
  primary key (user_id, day)
);

-- Every distinct scripture a user has ever linked to a note, with when.
create table public.progress_refs (
  user_id uuid not null references auth.users(id) on delete cascade,
  ref_key text not null,
  book text not null,                       -- USFM code
  first_day date not null,
  primary key (user_id, ref_key)
);
create index progress_refs_book_idx on public.progress_refs (user_id, book);

create or replace function public.track_progress_day() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.progress_days as p (user_id, day, notes_created, notes_updated, sermons_created, studies_created)
  values (
    new.user_id, new.activity_date,
    (new.activity_type = 'created')::int, (new.activity_type <> 'created')::int,
    (new.activity_type = 'created' and new.note_type = 'sermon')::int,
    (new.activity_type = 'created' and new.note_type = 'study')::int
  )
  on conflict (user_id, day) do update set
    notes_created = p.notes_created + excluded.notes_created,
    notes_updated = p.notes_updated + excluded.notes_updated,
    sermons_created = p.sermons_created + excluded.sermons_created,
    studies_created = p.studies_created + excluded.studies_created;
  return new;
end $$;

create trigger activity_progress after insert on public.activity_logs
  for each row execute function public.track_progress_day();

create or replace function public.track_progress_ref() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.source_type <> 'removed' then
    insert into public.progress_refs (user_id, ref_key, book, first_day)
    select r.user_id, r.ref_key, r.book, public.user_local_date(r.user_id)
    from public.scripture_references r where r.id = new.scripture_reference_id
    on conflict do nothing;
  end if;
  return new;
end $$;

create trigger note_scripture_progress after insert or update of source_type on public.note_scriptures
  for each row execute function public.track_progress_ref();

-- Backfill from what exists today.
insert into public.progress_days (user_id, day, notes_created, notes_updated, sermons_created, studies_created)
select user_id, activity_date,
  count(*) filter (where activity_type = 'created'),
  count(*) filter (where activity_type <> 'created'),
  count(*) filter (where activity_type = 'created' and note_type = 'sermon'),
  count(*) filter (where activity_type = 'created' and note_type = 'study')
from public.activity_logs
group by user_id, activity_date
on conflict do nothing;

insert into public.progress_refs (user_id, ref_key, book, first_day)
select r.user_id, r.ref_key, r.book, min(ns.created_at)::date
from public.note_scriptures ns
join public.scripture_references r on r.id = ns.scripture_reference_id
where ns.source_type <> 'removed'
group by r.user_id, r.ref_key, r.book
on conflict do nothing;

-- Weekly goal, week start and which badges have been celebrated already.
alter table public.user_preferences
  add column progress_preferences jsonb not null default '{"weeklyGoal":3,"weekStart":1,"seenBadges":[]}';

alter table public.progress_days enable row level security;
alter table public.progress_refs enable row level security;
create policy "read own progress days" on public.progress_days for select using (user_id = auth.uid());
create policy "read own progress refs" on public.progress_refs for select using (user_id = auth.uid());
grant select on public.progress_days, public.progress_refs to authenticated;
