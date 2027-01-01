-- Notifications for encouragements, and emoji reactions to them.
-- The receiver can acknowledge an encouragement with one emoji (no text replies).
-- The sender then gets a notification that their friend reacted.

alter table public.encouragements
  add column reaction text,
  add column reacted_at timestamptz,
  add column reaction_seen_at timestamptz,
  add constraint encouragements_reaction_check
    check (reaction is null or reaction in ('🙏', '❤️', '🙌', '😊', '🔥'));

create index encouragements_sender_reacted_idx on public.encouragements (sender, reacted_at desc) where reaction is not null;

-- React to an encouragement you received. Picking another emoji replaces the first.
create or replace function public.react_to_encouragement(enc uuid, emoji text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  if emoji not in ('🙏', '❤️', '🙌', '😊', '🔥') then raise exception 'pick one of the reactions'; end if;
  update public.encouragements
     set reaction = emoji, reacted_at = now(), reaction_seen_at = null, seen_at = coalesce(seen_at, now())
   where id = enc and receiver = me;
  if not found then raise exception 'that encouragement was not found'; end if;
end $$;

-- Your notifications, newest first: encouragements you received, and reactions to ones you sent.
create or replace function public.my_notifications() returns table (
  id uuid, kind text, person uuid, person_name text, message text, reaction text, created_at timestamptz, unread boolean
)
language sql stable security definer set search_path = public as $$
  select * from (
    select e.id, 'encouragement'::text, e.sender, coalesce(p.full_name, 'A friend'), e.message, e.reaction, e.created_at, e.seen_at is null
    from public.encouragements e join public.profiles p on p.id = e.sender
    where e.receiver = auth.uid() and e.created_at > now() - interval '30 days'
    union all
    select e.id, 'reaction'::text, e.receiver, coalesce(p.full_name, 'A friend'), e.message, e.reaction, e.reacted_at, e.reaction_seen_at is null
    from public.encouragements e join public.profiles p on p.id = e.receiver
    where e.sender = auth.uid() and e.reaction is not null and e.reacted_at > now() - interval '30 days'
  ) n
  order by n.created_at desc
  limit 50;
$$;

-- Opening your notifications clears the count.
create or replace function public.mark_notifications_seen() returns void
language sql security definer set search_path = public as $$
  update public.encouragements set seen_at = now() where receiver = auth.uid() and seen_at is null;
  update public.encouragements set reaction_seen_at = now() where sender = auth.uid() and reaction is not null and reaction_seen_at is null;
$$;

revoke all on function public.react_to_encouragement(uuid, text) from public, anon;
revoke all on function public.my_notifications() from public, anon;
revoke all on function public.mark_notifications_seen() from public, anon;
grant execute on function public.react_to_encouragement(uuid, text) to authenticated;
grant execute on function public.my_notifications() to authenticated;
grant execute on function public.mark_notifications_seen() to authenticated;
