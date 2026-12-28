-- Fix: searching a passage (e.g. "Romans 8") found nothing unless some note referenced
-- exactly that passage. The target book/chapters now come from the key itself.
-- "create or replace" keeps the existing grant to signed-in users.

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
  -- Read book and chapters straight from the key ("ROM.8", "ROM.8.1-ROM.8.4"), so a
  -- passage nobody has referenced exactly (e.g. the whole of Romans 8) still matches.
  target as (
    select t.* from (
      select substring(k.a from '^([1-3A-Z]{3})\.') as book,
             substring(k.a from '^[1-3A-Z]{3}\.([0-9]{1,3})')::int as chapter,
             substring(k.b from '^[1-3A-Z]{3}\.([0-9]{1,3})')::int as end_chapter
      from (select split_part(p_scripture, '-', 1) as a,
                   coalesce(nullif(split_part(p_scripture, '-', 2), ''), split_part(p_scripture, '-', 1)) as b) k
      where p_scripture is not null
    ) t
    where t.book is not null and t.chapter is not null and t.end_chapter is not null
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
