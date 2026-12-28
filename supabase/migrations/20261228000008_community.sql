-- ---------------------------------------------------------------------------
-- Community: friends, groups, shared challenges and notes shared into groups.
--
-- Privacy model ("progress only"):
--   * Friends and fellow group members can see your name, streak, weekly
--     progress, badges and challenge standing. Nothing else.
--   * Note contents are never visible to anyone, unless you share one specific
--     note into a group you belong to.
--   * People can find you by exact email or phone number (each can be turned
--     off), or through your invite link. There is no browsing or partial search.
--
-- Tables are read through RLS; every write goes through the functions below,
-- which check the caller (auth.uid()) themselves.
-- ---------------------------------------------------------------------------

create or replace function public.new_code(len int) returns text
language sql volatile as $$
  -- No 0/O/1/I so codes are easy to read aloud.
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, len)
$$;

-- Profile: phone, discoverability and a personal invite code.
alter table public.profiles
  add column phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column find_by_email boolean not null default true,
  add column find_by_phone boolean not null default true,
  add column friend_code text not null default public.new_code(8);
create unique index profiles_friend_code_idx on public.profiles (friend_code);
create index profiles_phone_idx on public.profiles (phone) where phone is not null;

-- ---------------------------------------------------------------------------
-- Friends
-- ---------------------------------------------------------------------------
create table public.friendships (
  requester uuid not null references auth.users(id) on delete cascade,
  addressee uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (requester, addressee),
  check (requester <> addressee)
);
-- One friendship per pair, whichever way round it was asked.
create unique index friendships_pair_idx on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index friendships_addressee_idx on public.friendships (addressee);

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique default public.new_code(10),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

-- Consistency challenges, counted automatically from progress_days.
--   weekly_days:  study `target` days a week, every week between start and end
--   active_days:  show up on `target` different days between start and end
--   notes:        write `target` notes between start and end
create table public.group_challenges (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  kind text not null check (kind in ('weekly_days', 'active_days', 'notes')),
  target integer not null check (target between 1 and 1000),
  start_date date not null,
  end_date date not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date and end_date <= start_date + 366),
  check (kind <> 'weekly_days' or target <= 7)
);
create index group_challenges_group_idx on public.group_challenges (group_id, end_date desc);

-- Notes deliberately shared into a group (read-only for other members).
create table public.group_notes (
  group_id uuid not null references public.groups(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  shared_by uuid not null references auth.users(id) on delete cascade,
  shared_at timestamptz not null default now(),
  primary key (group_id, note_id)
);
create index group_notes_note_idx on public.group_notes (note_id);

-- ---------------------------------------------------------------------------
-- Helpers (security definer so RLS policies can use them without recursion)
-- ---------------------------------------------------------------------------
create or replace function public.is_group_member(g uuid, u uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = g and user_id = u)
$$;

create or replace function public.group_role(g uuid, u uuid default auth.uid()) returns text
language sql stable security definer set search_path = public as $$
  select role from public.group_members where group_id = g and user_id = u
$$;

-- Can `viewer` see `target`'s progress? Themselves, accepted friends, or people sharing a group.
create or replace function public.can_see_progress(viewer uuid, target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select viewer = target
    or exists (select 1 from public.friendships f where f.status = 'accepted'
               and ((f.requester = viewer and f.addressee = target) or (f.requester = target and f.addressee = viewer)))
    or exists (select 1 from public.group_members a join public.group_members b on a.group_id = b.group_id
               where a.user_id = viewer and b.user_id = target)
$$;

create or replace function public.require_user() returns uuid
language plpgsql stable as $$
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  return auth.uid();
end $$;

-- ---------------------------------------------------------------------------
-- Finding people
-- ---------------------------------------------------------------------------
-- Exact matches only, at most 100 values, never yourself, respecting each person's settings.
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
  where h.id <> me
  order by h.id, h.matched_by;
end $$;

-- For the invite landing page: whose link is this?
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
  where p.friend_code = upper(trim(code));
end $$;

-- ---------------------------------------------------------------------------
-- Friendship actions
-- ---------------------------------------------------------------------------
-- Ask to be friends. If they already asked you, this accepts instead.
create or replace function public.request_friend(target uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user(); existing public.friendships;
begin
  if target = me then raise exception 'you cannot add yourself'; end if;
  if not exists (select 1 from public.profiles where id = target) then raise exception 'person not found'; end if;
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

-- Someone shared their invite link with you, so adding them is mutual straight away.
create or replace function public.add_friend_by_code(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user(); target uuid;
begin
  select id into target from public.profiles where friend_code = upper(trim(code));
  if target is null then raise exception 'invite not found'; end if;
  if target = me then raise exception 'this is your own invite link'; end if;
  insert into public.friendships (requester, addressee, status, accepted_at) values (target, me, 'accepted', now())
  on conflict ((least(requester, addressee)), (greatest(requester, addressee)))
  do update set status = 'accepted', accepted_at = coalesce(public.friendships.accepted_at, now());
  return target;
end $$;

create or replace function public.respond_friend(other uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  if accept then
    update public.friendships set status = 'accepted', accepted_at = now()
    where requester = other and addressee = me and status = 'pending';
  else
    delete from public.friendships where requester = other and addressee = me and status = 'pending';
  end if;
end $$;

-- Unfriend, or cancel a request you sent.
create or replace function public.remove_friend(other uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  delete from public.friendships
  where (requester = me and addressee = other) or (requester = other and addressee = me);
end $$;

create or replace function public.my_friends()
returns table (id uuid, full_name text, status text, since timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  return query
  select p.id, p.full_name,
    case when f.status = 'accepted' then 'friend' when f.requester = me then 'requested' else 'incoming' end,
    coalesce(f.accepted_at, f.created_at)
  from public.friendships f
  join public.profiles p on p.id = case when f.requester = me then f.addressee else f.requester end
  where me in (f.requester, f.addressee)
  order by p.full_name;
end $$;

create or replace function public.new_friend_code() returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user(); c text;
begin
  loop
    c := public.new_code(8);
    begin
      update public.profiles set friend_code = c where id = me;
      return c;
    exception when unique_violation then -- try another
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Progress others can see (progress only: dates and counts, never note content)
-- ---------------------------------------------------------------------------
create or replace function public.shared_progress_days(ids uuid[])
returns table (user_id uuid, day date, notes_created int, notes_updated int, sermons_created int, studies_created int)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  return query
  select d.user_id, d.day, d.notes_created, d.notes_updated, d.sermons_created, d.studies_created
  from public.progress_days d
  where d.user_id = any (ids[1:200]) and public.can_see_progress(me, d.user_id);
end $$;

-- Which books each person has studied and when (for scripture badges), without the verses.
create or replace function public.shared_progress_books(ids uuid[])
returns table (user_id uuid, book text, first_day date)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  return query
  select r.user_id, r.book, r.first_day
  from public.progress_refs r
  where r.user_id = any (ids[1:200]) and public.can_see_progress(me, r.user_id);
end $$;

-- Each person's own "today", so their streak is judged by their time zone, not yours.
create or replace function public.shared_progress_today(ids uuid[])
returns table (user_id uuid, today date)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  return query
  select u.id, public.user_local_date(u.id)
  from unnest(ids[1:200]) as u(id)
  where public.can_see_progress(me, u.id);
end $$;

-- ---------------------------------------------------------------------------
-- Group actions
-- ---------------------------------------------------------------------------
create or replace function public.create_group(name text, description text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user(); g uuid;
begin
  insert into public.groups (name, description, owner_id) values (trim(name), coalesce(trim(description), ''), me) returning id into g;
  insert into public.group_members (group_id, user_id, role) values (g, me, 'owner');
  return g;
end $$;

create or replace function public.group_by_code(code text)
returns table (id uuid, name text, description text, members bigint, is_member boolean)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  return query
  select g.id, g.name, g.description,
    (select count(*) from public.group_members m where m.group_id = g.id),
    public.is_group_member(g.id, me)
  from public.groups g where g.invite_code = upper(trim(code));
end $$;

create or replace function public.join_group(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user(); g uuid;
begin
  select id into g from public.groups where invite_code = upper(trim(code));
  if g is null then raise exception 'group invite not found'; end if;
  if (select count(*) from public.group_members where group_id = g) >= 500 then raise exception 'this group is full'; end if;
  insert into public.group_members (group_id, user_id) values (g, me) on conflict do nothing;
  return g;
end $$;

-- Leave a group. If the owner leaves, the longest-standing admin (or member) takes over;
-- the last person to leave deletes the group.
create or replace function public.leave_group(g uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user(); heir uuid;
begin
  delete from public.group_members where group_id = g and user_id = me;
  if not exists (select 1 from public.group_members where group_id = g) then
    delete from public.groups where id = g;
  elsif (select owner_id from public.groups where id = g) = me then
    select user_id into heir from public.group_members where group_id = g
    order by (role = 'admin') desc, joined_at limit 1;
    update public.groups set owner_id = heir where id = g;
    update public.group_members set role = 'owner' where group_id = g and user_id = heir;
  end if;
  delete from public.group_notes where group_id = g and shared_by = me;
end $$;

create or replace function public.update_group(g uuid, name text, description text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_user();
  if public.group_role(g) not in ('owner', 'admin') then raise exception 'only group admins can do that'; end if;
  update public.groups set name = trim(update_group.name), description = coalesce(trim(update_group.description), '') where id = g;
end $$;

create or replace function public.delete_group(g uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_user();
  if public.group_role(g) is distinct from 'owner' then raise exception 'only the group owner can delete it'; end if;
  delete from public.groups where id = g;
end $$;

create or replace function public.new_group_code(g uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  perform public.require_user();
  if public.group_role(g) not in ('owner', 'admin') then raise exception 'only group admins can do that'; end if;
  loop
    c := public.new_code(10);
    begin
      update public.groups set invite_code = c where id = g;
      return c;
    exception when unique_violation then
    end;
  end loop;
end $$;

-- Owners can make members admins (or back), and remove members.
create or replace function public.set_member_role(g uuid, member uuid, new_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_user();
  if public.group_role(g) is distinct from 'owner' then raise exception 'only the group owner can do that'; end if;
  if new_role not in ('admin', 'member') then raise exception 'unknown role'; end if;
  update public.group_members set role = new_role where group_id = g and user_id = member and role <> 'owner';
end $$;

create or replace function public.remove_member(g uuid, member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare my_role text := public.group_role(g);
begin
  perform public.require_user();
  if my_role not in ('owner', 'admin') then raise exception 'only group admins can do that'; end if;
  if public.group_role(g, member) = 'owner' or (my_role = 'admin' and public.group_role(g, member) = 'admin') then
    raise exception 'you cannot remove this member';
  end if;
  delete from public.group_members where group_id = g and user_id = member;
  delete from public.group_notes where group_id = g and shared_by = member;
end $$;

create or replace function public.group_people(g uuid)
returns table (user_id uuid, full_name text, role text, joined_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_user();
  if not public.is_group_member(g) then raise exception 'not a member of this group'; end if;
  return query
  select m.user_id, p.full_name, m.role, m.joined_at
  from public.group_members m join public.profiles p on p.id = m.user_id
  where m.group_id = g
  order by (m.role = 'owner') desc, (m.role = 'admin') desc, p.full_name;
end $$;

-- ---------------------------------------------------------------------------
-- Challenges
-- ---------------------------------------------------------------------------
create or replace function public.create_challenge(g uuid, title text, kind text, target int, start_date date, end_date date) returns uuid
language plpgsql security definer set search_path = public as $$
declare id uuid;
begin
  perform public.require_user();
  if public.group_role(g) not in ('owner', 'admin') then raise exception 'only group admins can start challenges'; end if;
  insert into public.group_challenges (group_id, title, kind, target, start_date, end_date, created_by)
  values (g, trim(title), kind, target, start_date, end_date, auth.uid()) returning group_challenges.id into id;
  return id;
end $$;

create or replace function public.delete_challenge(c uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g uuid; creator uuid;
begin
  perform public.require_user();
  select group_id, created_by into g, creator from public.group_challenges where id = c;
  if g is null then return; end if;
  if creator is distinct from auth.uid() and public.group_role(g) is distinct from 'owner' then
    raise exception 'only the person who started it or the group owner can remove a challenge';
  end if;
  delete from public.group_challenges where id = c;
end $$;

-- ---------------------------------------------------------------------------
-- Notes shared into a group
-- ---------------------------------------------------------------------------
create or replace function public.share_note(g uuid, n uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  if not public.is_group_member(g, me) then raise exception 'not a member of this group'; end if;
  if not exists (select 1 from public.notes where id = n and user_id = me and deleted_at is null) then
    raise exception 'note not found';
  end if;
  insert into public.group_notes (group_id, note_id, shared_by) values (g, n, me) on conflict do nothing;
end $$;

create or replace function public.unshare_note(g uuid, n uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  delete from public.group_notes
  where group_id = g and note_id = n and (shared_by = me or public.group_role(g, me) = 'owner');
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
  where gn.group_id = g
  order by gn.shared_at desc;
end $$;

create or replace function public.group_note(g uuid, n uuid)
returns table (note_id uuid, title text, note_type text, note_date date, minister_name text, location text, study_topic text, content jsonb, author_name text, shared_at timestamptz, is_mine boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_user();
  if not public.is_group_member(g) then raise exception 'not a member of this group'; end if;
  return query
  select x.id, x.title, x.note_type, x.note_date, x.minister_name, x.location, x.study_topic, x.content, p.full_name, gn.shared_at, x.user_id = auth.uid()
  from public.group_notes gn
  join public.notes x on x.id = gn.note_id and x.deleted_at is null
  join public.profiles p on p.id = gn.shared_by
  where gn.group_id = g and gn.note_id = n;
end $$;

-- ---------------------------------------------------------------------------
-- RLS and grants
-- ---------------------------------------------------------------------------
alter table public.friendships enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_challenges enable row level security;
alter table public.group_notes enable row level security;

create policy "see own friendships" on public.friendships for select using (auth.uid() in (requester, addressee));
create policy "members see group" on public.groups for select using (public.is_group_member(id));
create policy "members see memberships" on public.group_members for select using (public.is_group_member(group_id));
create policy "members see challenges" on public.group_challenges for select using (public.is_group_member(group_id));
create policy "members see shared notes" on public.group_notes for select using (public.is_group_member(group_id));

-- Read-only for signed-in users; all changes go through the functions above.
grant select on public.friendships, public.groups, public.group_members, public.group_challenges, public.group_notes to authenticated;

revoke all on function
  public.shared_progress_today(uuid[]),
  public.find_people(text[], text[]), public.profile_by_code(text), public.request_friend(uuid), public.add_friend_by_code(text),
  public.respond_friend(uuid, boolean), public.remove_friend(uuid), public.my_friends(), public.new_friend_code(),
  public.shared_progress_days(uuid[]), public.shared_progress_books(uuid[]), public.create_group(text, text),
  public.group_by_code(text), public.join_group(text), public.leave_group(uuid), public.update_group(uuid, text, text),
  public.delete_group(uuid), public.new_group_code(uuid), public.set_member_role(uuid, uuid, text), public.remove_member(uuid, uuid),
  public.group_people(uuid), public.create_challenge(uuid, text, text, int, date, date), public.delete_challenge(uuid),
  public.share_note(uuid, uuid), public.unshare_note(uuid, uuid), public.group_shared_notes(uuid), public.group_note(uuid, uuid),
  public.can_see_progress(uuid, uuid), public.is_group_member(uuid, uuid), public.group_role(uuid, uuid)
from public, anon;

grant execute on function
  public.shared_progress_today(uuid[]),
  public.find_people(text[], text[]), public.profile_by_code(text), public.request_friend(uuid), public.add_friend_by_code(text),
  public.respond_friend(uuid, boolean), public.remove_friend(uuid), public.my_friends(), public.new_friend_code(),
  public.shared_progress_days(uuid[]), public.shared_progress_books(uuid[]), public.create_group(text, text),
  public.group_by_code(text), public.join_group(text), public.leave_group(uuid), public.update_group(uuid, text, text),
  public.delete_group(uuid), public.new_group_code(uuid), public.set_member_role(uuid, uuid, text), public.remove_member(uuid, uuid),
  public.group_people(uuid), public.create_challenge(uuid, text, text, int, date, date), public.delete_challenge(uuid),
  public.share_note(uuid, uuid), public.unshare_note(uuid, uuid), public.group_shared_notes(uuid), public.group_note(uuid, uuid),
  public.is_group_member(uuid, uuid), public.group_role(uuid, uuid)
to authenticated;
