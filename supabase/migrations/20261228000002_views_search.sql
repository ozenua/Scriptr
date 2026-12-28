-- Read-side helpers. Views run with the caller's rights so RLS still applies.

-- Scripture library: one row per passage the user has referenced in live notes.
create or replace view public.scripture_library with (security_invoker = true) as
select
  s.id,
  s.user_id,
  s.ref_key,
  s.book,
  s.chapter,
  s.start_verse,
  s.end_chapter,
  s.end_verse,
  count(distinct n.id) as note_count,
  max(n.note_date) as last_referenced
from public.scripture_references s
join public.note_scriptures ns on ns.scripture_reference_id = s.id and ns.source_type <> 'removed'
join public.notes n on n.id = ns.note_id and n.deleted_at is null
group by s.id;

-- Topic list with usage counts.
create or replace view public.topic_stats with (security_invoker = true) as
select
  t.id,
  t.user_id,
  t.name,
  t.description,
  t.created_at,
  count(distinct n.id) filter (where n.id is not null) as note_count,
  max(n.note_date) as last_used
from public.topics t
left join public.note_topics nt on nt.topic_id = t.id
left join public.notes n on n.id = nt.note_id and n.deleted_at is null
group by t.id;

-- Full-text + fuzzy search over the caller's notes with optional filters.
create or replace function public.search_notes(
  q text default null,
  p_note_type text default null,
  p_series uuid default null,
  p_topic uuid default null,
  p_minister text default null,
  p_scripture text default null,          -- ref key; matches passages in the same book & chapter overlap
  p_from date default null,
  p_to date default null,
  p_limit integer default 50
) returns table (
  id uuid,
  title text,
  note_type text,
  note_date date,
  minister_name text,
  series_id uuid,
  updated_at timestamptz,
  snippet text,
  rank real
)
language sql stable security invoker as $$
  with query as (
    select case when coalesce(trim(q), '') = '' then null
                else websearch_to_tsquery('english', q) end as tsq
  ),
  target as (
    select s.book, s.chapter, s.end_chapter, s.start_verse, s.end_verse
    from public.scripture_references s
    where p_scripture is not null and s.ref_key = p_scripture
    limit 1
  )
  select
    n.id, n.title, n.note_type, n.note_date, n.minister_name, n.series_id, n.updated_at,
    case when (select tsq from query) is null then left(n.content_text, 180)
         else ts_headline('english', n.content_text, (select tsq from query),
                          'MaxFragments=1,MaxWords=28,MinWords=12,StartSel=<mark>,StopSel=</mark>')
    end as snippet,
    case when (select tsq from query) is null then 0
         else ts_rank(n.search, (select tsq from query)) end as rank
  from public.notes n
  where n.deleted_at is null
    and (q is null or trim(q) = ''
         or n.search @@ (select tsq from query)
         or n.title ilike '%' || q || '%'
         or n.minister_name ilike '%' || q || '%')
    and (p_note_type is null or n.note_type = p_note_type)
    and (p_series is null or n.series_id = p_series)
    and (p_minister is null or n.minister_name ilike '%' || p_minister || '%')
    and (p_from is null or n.note_date >= p_from)
    and (p_to is null or n.note_date <= p_to)
    and (p_topic is null or exists (
          select 1 from public.note_topics nt where nt.note_id = n.id and nt.topic_id = p_topic))
    and (p_scripture is null or exists (
          select 1
          from public.note_scriptures ns
          join public.scripture_references s on s.id = ns.scripture_reference_id
          cross join target t
          where ns.note_id = n.id and ns.source_type <> 'removed'
            and s.book = t.book
            -- chapter ranges overlap
            and s.chapter <= t.end_chapter and s.end_chapter >= t.chapter))
  order by rank desc, n.note_date desc, n.updated_at desc
  limit greatest(1, least(p_limit, 200));
$$;
