-- =============================================================================
-- App Review demo content. Run once in the Supabase SQL editor.
--
-- Before running:
--   1. In the Scriptr app, sign up two accounts with passwords you choose and confirm both emails, e.g.
--        reviewer  ozenuaoluwatobi+review@gmail.com   (the login you give Apple)
--        friend    ozenuaoluwatobi+friend@gmail.com   (someone for the reviewer to report or block)
--      Gmail delivers "+anything" addresses to your own inbox.
--   2. Put those two emails in the lines marked EDIT below.
--
-- It fills the reviewer with notes, a series, scriptures, topics and progress, makes the two accounts friends,
-- and puts both in a group where the friend has shared a note. It refuses to touch an account that already
-- has notes, so it can't overwrite real data. Everything here is made up; no real preachers are named.
-- To start again: delete both accounts in Authentication › Users, sign up again, rerun.
-- =============================================================================

create or replace function pg_temp.doc(lines text[]) returns jsonb language sql immutable as $$
  -- "## x" heading, "- x" bullet, "> x" quote, anything else a paragraph. Consecutive bullets share a list.
  with l as (select line, ord from unnest(lines) with ordinality as t(line, ord)),
  g as (select line, ord, sum(case when line like '- %' then 0 else 1 end) over (order by ord) as grp from l),
  blocks as (
    select min(ord) as ord,
      case when bool_and(line like '- %') then jsonb_build_object('type', 'bulletList', 'content',
             jsonb_agg(jsonb_build_object('type', 'listItem', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content',
               jsonb_build_array(jsonb_build_object('type', 'text', 'text', substr(line, 3)))))) order by ord))
      end as node
    from g where line like '- %' group by grp
    union all
    select ord, case
      when line like '## %' then jsonb_build_object('type', 'heading', 'attrs', jsonb_build_object('level', 3), 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', substr(line, 4))))
      when line like '> %' then jsonb_build_object('type', 'blockquote', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', substr(line, 3))))))
      else jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', line)))
    end from l where line not like '- %'
  )
  select jsonb_build_object('type', 'doc', 'content', jsonb_agg(node order by ord)) from blocks
$$;

create or replace function pg_temp.plain(lines text[]) returns text language sql immutable as $$
  select string_agg(regexp_replace(line, '^(## |- |> )', ''), E'\n') from unnest(lines) as line
$$;

do $$
declare
  reviewer_email text := 'ozenuaoluwatobi+review@gmail.com';  -- EDIT
  friend_email   text := 'ozenuaoluwatobi+friend@gmail.com';  -- EDIT
  r uuid; f uuid; s uuid; g uuid; n uuid; ref uuid; t uuid; t_name text;
  today date := current_date;
  note record;
begin
  select id into r from auth.users where lower(email) = lower(reviewer_email);
  select id into f from auth.users where lower(email) = lower(friend_email);
  if r is null then raise exception 'No account for %. Sign it up in the app first.', reviewer_email; end if;
  if f is null then raise exception 'No account for %. Sign it up in the app first.', friend_email; end if;
  if r = f then raise exception 'Use two different accounts.'; end if;
  if exists (select 1 from public.notes where user_id in (r, f)) then
    raise exception 'One of these accounts already has notes. This only fills empty demo accounts.';
  end if;

  update public.profiles set full_name = 'Jordan Reviewer', bio = 'Taking notes on Sundays and digging in midweek.', location = 'Lagos' where id = r;
  update public.profiles set full_name = 'Sam Friend', bio = 'Tuesday night Bible study.', location = 'Abuja' where id = f;

  insert into public.series (user_id, title, description, start_date, end_date)
  values (r, 'Walking by Faith', 'A four-week teaching series on trusting God.', today - 21, today - 7) returning id into s;

  for note in
    select * from (values
      (1, 'sermon', 'Faith that moves', 'Pastor Daniel Reed', 'Grace Community Church', null, 'HEB.11.1', 21, s,
       array['## Main text', '> Now faith is the substance of things hoped for, the evidence of things not seen. Hebrews 11:1',
             'Faith is not wishful thinking. It is confidence in the character of God.',
             '## Three marks of living faith', '- It hears: Romans 10:17', '- It obeys: James 2:17', '- It endures: Hebrews 12:1-2',
             '## Take home', 'Write down one promise and act on it this week.'],
       array['HEB.11.1', 'ROM.10.17', 'JAS.2.17', 'HEB.12.1-HEB.12.2'], array['Faith', 'Obedience']),
      (2, 'sermon', 'When God seems silent', 'Pastor Daniel Reed', 'Grace Community Church', null, 'PSA.46.10', 14, s,
       array['## Main text', 'Psalm 46:10 Be still, and know that I am God.',
             'Silence is not absence. Abraham waited, Joseph waited, and God was working the whole time.',
             '- Keep praying: 1 Thessalonians 5:17', '- Keep gathering: Hebrews 10:25', '- Keep remembering what He has done',
             '## Question', 'Where have I mistaken waiting for being forgotten?'],
       array['PSA.46.10', '1TH.5.17', 'HEB.10.25'], array['Faith', 'Prayer']),
      (3, 'sermon', 'Faith and works together', 'Rev. Sarah Okafor', 'Grace Community Church', null, 'JAS.2.26', 7, s,
       array['James 2:26 faith without works is dead.', 'We are saved by grace through faith (Ephesians 2:8-9), and created for good works (Ephesians 2:10).',
             '## This week', '- Visit someone who is unwell', '- Give quietly'],
       array['JAS.2.26', 'EPH.2.8-EPH.2.9', 'EPH.2.10'], array['Faith', 'Service']),
      (4, 'study', 'The Good Shepherd', null, null, 'Psalm 23', 'PSA.23', 5, null,
       array['## Observations', 'Psalm 23 moves from green pastures to the valley to the table. The Shepherd is with us in each place.',
             '- v1 provision', '- v4 presence in the dark', '- v6 goodness and mercy follow me',
             '## Cross-reference', 'John 10:11 I am the good shepherd.'],
       array['PSA.23', 'JHN.10.11'], array['Prayer', 'Comfort']),
      (5, 'study', 'Sermon on the Mount: the Beatitudes', null, null, 'Matthew 5', 'MAT.5.3-MAT.5.12', 3, null,
       array['Matthew 5:3-12. Each blessing turns the world''s idea of success upside down.',
             '## Notes', '- Poor in spirit: the kingdom is a gift', '- Meek: strength under control', '- Peacemakers: called children of God',
             '## Prayer', 'Lord, make me a peacemaker at home and at work.'],
       array['MAT.5.3-MAT.5.12'], array['Kingdom']),
      (6, 'sermon', 'Joy in every season', 'Rev. Sarah Okafor', 'Grace Community Church', null, 'PHP.4.4', 0, null,
       array['Philippians 4:4 Rejoice in the Lord always.', 'Paul wrote this from prison. Joy is rooted in Christ, not circumstances.',
             '- Philippians 4:6-7 prayer replaces worry', '- Philippians 4:11 contentment is learned',
             '## Apply', 'Start each morning this week with three things I''m thankful for.'],
       array['PHP.4.4', 'PHP.4.6-PHP.4.7', 'PHP.4.11'], array['Joy', 'Prayer'])
    ) as v(pos, kind, title, minister, place, topic, primary_ref, days_ago, series_id, body, refs, topics)
  loop
    insert into public.notes (user_id, note_type, title, content, content_text, minister_name, location, study_topic, primary_scripture, note_date, series_id, series_position)
    values (r, note.kind, note.title, pg_temp.doc(note.body), pg_temp.plain(note.body), note.minister, note.place, note.topic, note.primary_ref,
            today - note.days_ago, note.series_id, case when note.series_id is null then null else note.pos end)
    returning id into n;

    for i in 1 .. array_length(note.refs, 1) loop
      insert into public.scripture_references (user_id, ref_key, book, chapter, start_verse, end_chapter, end_verse)
      select r, k, split_part(a, '.', 1), split_part(a, '.', 2)::int, nullif(split_part(a, '.', 3), '')::int,
             split_part(coalesce(nullif(b, ''), a), '.', 2)::int, nullif(split_part(coalesce(nullif(b, ''), a), '.', 3), '')::int
      from (select note.refs[i] as k, split_part(note.refs[i], '-', 1) as a, split_part(note.refs[i], '-', 2) as b) x
      on conflict (user_id, ref_key) do update set ref_key = excluded.ref_key
      returning id into ref;
      insert into public.note_scriptures (user_id, note_id, scripture_reference_id, source_type, source_position)
      values (r, n, ref, 'manual', i) on conflict do nothing;
    end loop;

    foreach t_name in array note.topics loop
      insert into public.topics (user_id, name) values (r, t_name)
      on conflict (user_id, lower(trim(name))) do update set name = excluded.name returning id into t;
      insert into public.note_topics (user_id, note_id, topic_id) values (r, n, t) on conflict do nothing;
    end loop;
  end loop;

  -- The note triggers logged everything as today; spread activity over the notes' own dates so streaks and the
  -- progress tab look like three weeks of use.
  update public.activity_logs a set activity_date = x.note_date from public.notes x where a.note_id = x.id and a.user_id = r;
  delete from public.progress_days where user_id = r;
  insert into public.progress_days (user_id, day, notes_created, sermons_created, studies_created)
  select r, note_date, count(*), count(*) filter (where note_type = 'sermon'), count(*) filter (where note_type = 'study')
  from public.notes where user_id = r group by note_date;
  update public.progress_refs pr set first_day = (
    select min(x.note_date) from public.note_scriptures ns join public.notes x on x.id = ns.note_id
    join public.scripture_references sr on sr.id = ns.scripture_reference_id where sr.ref_key = pr.ref_key and x.user_id = r)
  where pr.user_id = r;

  -- A friend with one note, shared into a group with the reviewer, so Report and Block can be tried.
  insert into public.friendships (requester, addressee, status, accepted_at) values (f, r, 'accepted', now() - interval '10 days');
  insert into public.groups (name, description, owner_id) values ('Tuesday Bible Study', 'We read a chapter a week and share notes.', r) returning id into g;
  insert into public.group_members (group_id, user_id, role) values (g, r, 'owner'), (g, f, 'member');
  insert into public.notes (user_id, note_type, title, content, content_text, study_topic, primary_scripture, note_date)
  values (f, 'study', 'Notes on Psalm 23', pg_temp.doc(array['The Lord is my shepherd. Psalm 23:1', 'Reading it slowly this week, one verse a day.']),
          'The Lord is my shepherd. Psalm 23:1' || E'\n' || 'Reading it slowly this week, one verse a day.', 'Psalm 23', 'PSA.23.1', today - 2)
  returning id into n;
  insert into public.group_notes (group_id, note_id, shared_by, shared_at) values (g, n, f, now() - interval '2 days');
  insert into public.group_challenges (group_id, title, kind, target, start_date, end_date, created_by)
  values (g, 'Study 3 days a week', 'weekly_days', 3, today - 14, today + 14, r);

  update public.activity_logs a set activity_date = x.note_date from public.notes x where a.note_id = x.id and a.user_id = f;
  delete from public.progress_days where user_id = f;
  insert into public.progress_days (user_id, day, notes_created, studies_created) values (f, today - 2, 1, 1);

  raise notice 'Done: % notes, group "Tuesday Bible Study", friend %.', (select count(*) from public.notes where user_id = r), friend_email;
end $$;
