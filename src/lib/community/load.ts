import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeProgress, earnedBadges, type Progress, type ProgressDay } from "@/lib/progress/compute";
import type { Challenge } from "./challenges";

export interface Person {
  id: string;
  full_name: string;
}

export interface PersonProgress {
  progress: Progress;
  badges: number;
  days: ProgressDay[];
}

const rpcRows = <T,>(r: { data: unknown; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as T[];
};

/**
 * Progress for people the viewer is allowed to see (themselves, friends, fellow
 * group members). The database decides who that is; anyone else simply returns
 * no rows. Each person's streak is judged by their own local date.
 */
export async function peopleProgress(supabase: SupabaseClient, ids: string[]) {
  const out = new Map<string, PersonProgress>();
  if (!ids.length) return out;
  const [days, books, todays] = await Promise.all([
    supabase.rpc("shared_progress_days", { ids }),
    supabase.rpc("shared_progress_books", { ids }),
    supabase.rpc("shared_progress_today", { ids }),
  ]);
  const dayRows = rpcRows<ProgressDay & { user_id: string }>(days);
  const bookRows = rpcRows<{ user_id: string; book: string; first_day: string }>(books);
  const todayRows = rpcRows<{ user_id: string; today: string }>(todays);
  for (const { user_id, today } of todayRows) {
    const mine = dayRows.filter((d) => d.user_id === user_id);
    // Verses aren't shared, only books, so each row stands for one scripture.
    const refs = bookRows.filter((b) => b.user_id === user_id).map((b, i) => ({ ref_key: `${b.book}#${i}`, book: b.book, first_day: b.first_day }));
    const progress = computeProgress(mine, refs, today, { weeklyGoal: 3, weekStart: 1 }, 4);
    out.set(user_id, { progress, badges: earnedBadges(progress.badges).length, days: mine });
  }
  return out;
}

export interface Friend extends Person {
  status: "friend" | "requested" | "incoming";
  since: string;
}

export async function loadCommunity(supabase: SupabaseClient, userId: string) {
  const probe = await supabase.rpc("my_friends");
  // Community migration not applied yet.
  if (probe.error && /schema cache|does not exist/i.test(probe.error.message)) return null;
  const [friendsRes, profileRes, membershipsRes] = await Promise.all([
    supabase.rpc("my_friends"),
    supabase.from("profiles").select("friend_code, phone, find_by_email, find_by_phone").eq("id", userId).maybeSingle(),
    supabase.from("group_members").select("role, groups(id, name, description)").eq("user_id", userId),
  ]);
  const friends = rpcRows<Friend>(friendsRes);
  const accepted = friends.filter((f) => f.status === "friend");
  const groups = (membershipsRes.data ?? [])
    .map((m) => ({ role: m.role as string, ...(m.groups as unknown as { id: string; name: string; description: string }) }))
    .filter((g) => g.id)
    .sort((a, b) => a.name.localeCompare(b.name));

  const [progress, counts] = await Promise.all([
    peopleProgress(supabase, accepted.map((f) => f.id)),
    groups.length
      ? supabase.from("group_members").select("group_id").in("group_id", groups.map((g) => g.id))
      : Promise.resolve({ data: [] as { group_id: string }[] }),
  ]);
  const memberCount = new Map<string, number>();
  for (const r of counts.data ?? []) memberCount.set(r.group_id, (memberCount.get(r.group_id) ?? 0) + 1);

  return {
    friends: accepted,
    incoming: friends.filter((f) => f.status === "incoming"),
    outgoing: friends.filter((f) => f.status === "requested"),
    progress,
    groups: groups.map((g) => ({ ...g, members: memberCount.get(g.id) ?? 1 })),
    profile: profileRes.data as { friend_code: string; phone: string | null; find_by_email: boolean; find_by_phone: boolean } | null,
  };
}

export interface GroupMember extends Person {
  user_id: string;
  role: "owner" | "admin" | "member";
  joined_at: string;
}

export interface SharedNote {
  note_id: string;
  title: string;
  note_type: "sermon" | "study";
  note_date: string;
  minister_name: string | null;
  author_id: string;
  author_name: string;
  shared_at: string;
  excerpt: string;
}

export async function loadGroup(supabase: SupabaseClient, groupId: string) {
  const { data: group } = await supabase.from("groups").select("id, name, description, owner_id, invite_code, created_at").eq("id", groupId).maybeSingle();
  if (!group) return null; // not found, or not a member (RLS)
  const [peopleRes, challengesRes, notesRes] = await Promise.all([
    supabase.rpc("group_people", { g: groupId }),
    supabase.from("group_challenges").select("id, group_id, title, kind, target, start_date, end_date, created_by").eq("group_id", groupId).order("end_date", { ascending: false }),
    supabase.rpc("group_shared_notes", { g: groupId }),
  ]);
  const members = rpcRows<Omit<GroupMember, "id"> & { full_name: string }>(peopleRes).map((m) => ({ ...m, id: m.user_id })) as GroupMember[];
  const progress = await peopleProgress(supabase, members.map((m) => m.user_id));
  return {
    group: group as { id: string; name: string; description: string; owner_id: string; invite_code: string; created_at: string },
    members,
    challenges: (challengesRes.data ?? []) as Challenge[],
    notes: rpcRows<SharedNote>(notesRes),
    progress,
  };
}
