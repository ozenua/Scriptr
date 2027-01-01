-- Report and block (App Store Guideline 1.2: apps with user content need both).
-- Blocking someone hides their shared notes and encouragements from you (and yours from them),
-- ends any friendship and stops new friend requests either way. Reports are kept for review.

-- ---------------------------------------------------------------------------
-- Blocks
-- ---------------------------------------------------------------------------
create table if not exists public.blocks (
  blocker uuid not null default auth.uid() references auth.users(id) on delete cascade,
  blocked uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked);
alter table public.blocks enable row level security;
grant select on public.blocks to authenticated;
drop policy if exists "blocks: own" on public.blocks;
create policy "blocks: own" on public.blocks for select to authenticated using (blocker = auth.uid());

-- True if either person has blocked the other.
create or replace function public.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

create or replace function public.block_user(target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  if target = me then raise exception 'you cannot block yourself'; end if;
  insert into public.blocks (blocker, blocked) values (me, target) on conflict do nothing;
  delete from public.friendships
  where (requester = me and addressee = target) or (requester = target and addressee = me);
end $$;

create or replace function public.unblock_user(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.blocks where blocker = public.require_user() and blocked = target;
end $$;

-- People you blocked, for Settings › Blocked people.
create or replace function public.my_blocks() returns table (id uuid, full_name text, blocked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.blocked, coalesce(p.full_name, 'Someone'), b.created_at
  from public.blocks b left join public.profiles p on p.id = b.blocked
  where b.blocker = auth.uid()
  order by b.created_at desc;
$$;

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('note', 'person', 'group')),
  target_id uuid not null,
  group_id uuid references public.groups(id) on delete set null,
  reason text not null check (reason in ('spam', 'harassment', 'hate', 'sexual', 'violence', 'false', 'other')),
  details text check (char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists reports_open_idx on public.reports (created_at) where status = 'open';
alter table public.reports enable row level security;
grant select on public.reports to authenticated;
drop policy if exists "reports: own" on public.reports;
create policy "reports: own" on public.reports for select to authenticated using (reporter = auth.uid());

-- File a report. You can only report what you can see: a note shared in a group you're in,
-- a person in one of your groups or friend lists, or a group you're in.
create or replace function public.report_content(kind text, target uuid, grp uuid default null, reason text default 'other', details text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user(); new_id uuid;
begin
  if kind = 'note' then
    if grp is null or not public.is_group_member(grp, me)
       or not exists (select 1 from public.group_notes where group_id = grp and note_id = target) then
      raise exception 'note not found';
    end if;
  elsif kind = 'group' then
    if not public.is_group_member(target, me) then raise exception 'group not found'; end if;
  elsif kind = 'person' then
    if target = me or not exists (select 1 from public.profiles where id = target) then raise exception 'person not found'; end if;
  else
    raise exception 'unknown report type';
  end if;
  if (select count(*) from public.reports where reporter = me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many reports today';
  end if;
  insert into public.reports (reporter, kind, target_id, group_id, reason, details)
  values (me, kind, target, grp, reason, nullif(trim(coalesce(details, '')), ''))
  returning id into new_id;
  return new_id;
end $$;

-- ---------------------------------------------------------------------------
-- Existing functions, now respecting blocks
-- ---------------------------------------------------------------------------
-- group_note gains author_id (so the app can offer Block), so it's dropped and recreated.
drop function if exists public.group_note(uuid, uuid);
create function public.group_note(g uuid, n uuid)
returns table (note_id uuid, title text, note_type text, note_date date, minister_name text, location text, study_topic text, content jsonb, author_id uuid, author_name text, shared_at timestamptz, is_mine boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_user();
  if not public.is_group_member(g) then raise exception 'not a member of this group'; end if;
  return query
  select x.id, x.title, x.note_type, x.note_date, x.minister_name, x.location, x.study_topic, x.content, gn.shared_by, p.full_name, gn.shared_at, x.user_id = auth.uid()
  from public.group_notes gn
  join public.notes x on x.id = gn.note_id and x.deleted_at is null
  join public.profiles p on p.id = gn.shared_by
  where gn.group_id = g and gn.note_id = n and not public.is_blocked(auth.uid(), gn.shared_by);
end $$;

create or replace function public.request_friend(target uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user(); existing public.friendships;
begin
  if target = me then raise exception 'you cannot add yourself'; end if;
  if not exists (select 1 from public.profiles where id = target) or public.is_blocked(me, target) then raise exception 'person not found'; end if;
  select * into existing from public.friendships
  where least(requester, addressee) = least(me, target) and greatest(requester, addressee) = greatest(me, target);
  if found then
    if existing.status = 'pending' and existing.addressee = me then
      update public.friendships set status = 'accepted', accepted_at = now()
      where requester = existing.requester and addressee = existing.addressee;
      return 'accepted';
    end if;
    return existing.status;
  end if;
  insert into public.friendships (requester, addressee, status) values (me, target, 'pending');
  return 'pending';
end $$;

create or replace function public.add_friend_by_code(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user(); target uuid;
begin
  select id into target from public.profiles where friend_code = upper(trim(code));
  if target is null or public.is_blocked(me, target) then raise exception 'invite not found'; end if;
  if target = me then raise exception 'this is your own invite link'; end if;
  insert into public.friendships (requester, addressee, status, accepted_at) values (target, me, 'accepted', now())
  on conflict ((least(requester, addressee)), (greatest(requester, addressee)))
  do update set status = 'accepted', accepted_at = coalesce(public.friendships.accepted_at, now());
  return target;
end $$;

create or replace function public.profile_by_code(code text)
returns table (id uuid, full_name text, relation text)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  return query
  select p.id, p.full_name,
    case
      when p.id = me then 'self'
      when f.status = 'accepted' then 'friend'
      when f.requester = me then 'requested'
      when f.addressee = me then 'incoming'
      else 'none'
    end
  from public.profiles p
  left join public.friendships f
    on least(f.requester, f.addressee) = least(me, p.id) and greatest(f.requester, f.addressee) = greatest(me, p.id)
  where p.friend_code = upper(trim(code)) and not public.is_blocked(me, p.id);
end $$;

create or replace function public.find_people(emails text[] default '{}', phones text[] default '{}')
returns table (id uuid, full_name text, matched_by text, matched_value text, relation text)
language plpgsql stable security definer set search_path = public, auth as $$
declare me uuid := public.require_user();
begin
  if coalesce(array_length(emails, 1), 0) + coalesce(array_length(phones, 1), 0) > 100 then
    raise exception 'too many lookups';
  end if;
  return query
  with hits as (
    -- Match the verified sign-in email (auth.users), never the editable copy on profiles.
    select p.id, p.full_name, 'email'::text as matched_by, lower(u.email::text) as matched_value
    from public.profiles p
    join auth.users u on u.id = p.id and u.email_confirmed_at is not null
    where p.find_by_email and lower(u.email::text) = any (select lower(trim(e)) from unnest(emails) e)
    union
    select p.id, p.full_name, 'phone', p.phone
    from public.profiles p
    where p.find_by_phone and p.phone is not null and p.phone = any (phones)
  )
  select distinct on (h.id) h.id, h.full_name, h.matched_by, h.matched_value,
    case
      when f.status = 'accepted' then 'friend'
      when f.requester = me then 'requested'
      when f.addressee = me then 'incoming'
      else 'none'
    end
  from hits h
  left join public.friendships f
    on least(f.requester, f.addressee) = least(me, h.id) and greatest(f.requester, f.addressee) = greatest(me, h.id)
  where h.id <> me and not public.is_blocked(me, h.id)
  order by h.id, h.matched_by;
end $$;

create or replace function public.group_shared_notes(g uuid)
returns table (note_id uuid, title text, note_type text, note_date date, minister_name text, author_id uuid, author_name text, shared_at timestamptz, excerpt text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_user();
  if not public.is_group_member(g) then raise exception 'not a member of this group'; end if;
  return query
  select n.id, n.title, n.note_type, n.note_date, n.minister_name, gn.shared_by, p.full_name, gn.shared_at, left(n.content_text, 240)
  from public.group_notes gn
  join public.notes n on n.id = gn.note_id and n.deleted_at is null
  join public.profiles p on p.id = gn.shared_by
  where gn.group_id = g and not public.is_blocked(auth.uid(), gn.shared_by)
  order by gn.shared_at desc;
end $$;

create or replace function public.my_encouragements() returns table (
  id uuid, sender uuid, sender_name text, message text, created_at timestamptz, seen_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select e.id, e.sender, coalesce(p.full_name, 'A friend'), e.message, e.created_at, e.seen_at
  from public.encouragements e join public.profiles p on p.id = e.sender
  where e.receiver = auth.uid() and not public.is_blocked(auth.uid(), e.sender) and e.created_at > now() - interval '30 days'
  order by e.created_at desc
  limit 50;
$$;

create or replace function public.my_notifications() returns table (
  id uuid, kind text, person uuid, person_name text, message text, reaction text, created_at timestamptz, unread boolean
)
language sql stable security definer set search_path = public as $$
  select * from (
    select e.id, 'encouragement'::text, e.sender, coalesce(p.full_name, 'A friend'), e.message, e.reaction, e.created_at, e.seen_at is null
    from public.encouragements e join public.profiles p on p.id = e.sender
    where e.receiver = auth.uid() and not public.is_blocked(auth.uid(), e.sender) and e.created_at > now() - interval '30 days'
    union all
    select e.id, 'reaction'::text, e.receiver, coalesce(p.full_name, 'A friend'), e.message, e.reaction, e.reacted_at, e.reaction_seen_at is null
    from public.encouragements e join public.profiles p on p.id = e.receiver
    where e.sender = auth.uid() and not public.is_blocked(auth.uid(), e.receiver) and e.reaction is not null and e.reacted_at > now() - interval '30 days'
  ) n
  order by n.created_at desc
  limit 50;
$$;

revoke all on function public.is_blocked(uuid, uuid) from public, anon;
revoke all on function public.block_user(uuid) from public, anon;
revoke all on function public.unblock_user(uuid) from public, anon;
revoke all on function public.my_blocks() from public, anon;
revoke all on function public.report_content(text, uuid, uuid, text, text) from public, anon;
revoke all on function public.group_note(uuid, uuid) from public, anon;
grant execute on function public.is_blocked(uuid, uuid) to authenticated;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;
grant execute on function public.my_blocks() to authenticated;
grant execute on function public.report_content(text, uuid, uuid, text, text) to authenticated;
grant execute on function public.group_note(uuid, uuid) to authenticated;
