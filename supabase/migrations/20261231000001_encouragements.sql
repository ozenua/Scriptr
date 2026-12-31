-- Encouragements: a single nudge from one friend to another ("Praying for you today").
-- Not a chat: the receiver can't reply. Friends only, at most one per sender→receiver
-- per day, and a short message. The receiver sees them in their requests/bell list.

create table public.encouragements (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references public.profiles(id) on delete cascade,
  receiver uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 140),
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  check (sender <> receiver)
);
create index encouragements_receiver_idx on public.encouragements (receiver, created_at desc);

alter table public.encouragements enable row level security;

-- Each person reads what they sent and what they received. Writes go through the functions below.
create policy "encouragements: read own" on public.encouragements
  for select using (auth.uid() = sender or auth.uid() = receiver);

create or replace function public.send_encouragement(target uuid, message text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user(); msg text := trim(message); new_id uuid;
begin
  if target = me then raise exception 'you cannot encourage yourself'; end if;
  if msg is null or char_length(msg) = 0 then raise exception 'write a few words first'; end if;
  if char_length(msg) > 140 then raise exception 'keep it under 140 characters'; end if;
  if not exists (
    select 1 from public.friendships
    where status = 'accepted'
      and least(requester, addressee) = least(me, target)
      and greatest(requester, addressee) = greatest(me, target)
  ) then raise exception 'you can only encourage friends'; end if;
  if exists (
    select 1 from public.encouragements
    where sender = me and receiver = target and created_at > now() - interval '20 hours'
  ) then raise exception 'you already encouraged them today'; end if;
  insert into public.encouragements (sender, receiver, message) values (me, target, msg) returning id into new_id;
  return new_id;
end $$;

-- What you've received lately, newest first, with the sender's name.
create or replace function public.my_encouragements() returns table (
  id uuid, sender uuid, sender_name text, message text, created_at timestamptz, seen_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select e.id, e.sender, coalesce(p.full_name, 'A friend'), e.message, e.created_at, e.seen_at
  from public.encouragements e join public.profiles p on p.id = e.sender
  where e.receiver = auth.uid() and e.created_at > now() - interval '30 days'
  order by e.created_at desc
  limit 50;
$$;

create or replace function public.mark_encouragements_seen() returns void
language sql security definer set search_path = public as $$
  update public.encouragements set seen_at = now() where receiver = auth.uid() and seen_at is null;
$$;

revoke all on function public.send_encouragement(uuid, text) from public, anon;
revoke all on function public.my_encouragements() from public, anon;
revoke all on function public.mark_encouragements_seen() from public, anon;
grant execute on function public.send_encouragement(uuid, text) to authenticated;
grant execute on function public.my_encouragements() to authenticated;
grant execute on function public.mark_encouragements_seen() to authenticated;
