"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { countryOf, toE164 } from "@/lib/community/phone";
import type { ChallengeKind } from "@/lib/community/challenges";

type Result<T = undefined> = { ok: true; data?: T } | { error: string };

/** Turn database errors into something a person can act on. */
function friendly(message: string) {
  const m = message.toLowerCase();
  if (m.includes("not authenticated")) return "Please sign in again.";
  if (m.includes("check constraint") && m.includes("group_challenges")) return "Check the challenge dates and goal.";
  if (m.includes("phone")) return "That phone number doesn't look right.";
  return message.charAt(0).toUpperCase() + message.slice(1) + (message.endsWith(".") ? "" : ".");
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<Result<T>> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return { error: friendly(error.message) };
  return { ok: true, data: data as T };
}

function done<T>(r: Result<T>, ...paths: string[]) {
  if ("ok" in r) for (const p of paths) revalidatePath(p);
  return r;
}

// ---------------------------------------------------------------------------
// Finding and adding friends
// ---------------------------------------------------------------------------
export interface Match {
  id: string;
  full_name: string;
  matched_by: "email" | "phone";
  matched_value: string;
  relation: "none" | "friend" | "requested" | "incoming";
}

/**
 * Look people up by exact email or phone. Contacts picked from the phone are
 * matched here and nothing is stored. Local numbers are read using the
 * country of the user's own phone number.
 */
export async function findPeople(input: { emails?: string[]; phones?: string[] }): Promise<Result<Match[]>> {
  const { supabase, user } = await requireUser();
  const emails = [...new Set((input.emails ?? []).map((e) => e.trim().toLowerCase()).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)))].slice(0, 50);
  let phones: string[] = [];
  if (input.phones?.length) {
    const { data: me } = await supabase.from("profiles").select("phone").eq("id", user.id).maybeSingle();
    const country = countryOf(me?.phone);
    phones = [...new Set(input.phones.map((p) => toE164(p, country)).filter((p): p is string => !!p))].slice(0, 50);
  }
  if (!emails.length && !phones.length) return { ok: true, data: [] };
  return rpc<Match[]>("find_people", { emails, phones });
}

export async function requestFriend(id: string) {
  return done(await rpc<string>("request_friend", { target: id }), "/community");
}

export async function respondFriend(id: string, accept: boolean) {
  return done(await rpc("respond_friend", { other: id, accept }), "/community", "/home");
}

export async function removeFriend(id: string) {
  return done(await rpc("remove_friend", { other: id }), "/community");
}

export async function addFriendByCode(code: string) {
  return done(await rpc<string>("add_friend_by_code", { code }), "/community");
}

export async function newFriendCode() {
  return done(await rpc<string>("new_friend_code"), "/community");
}

/** Phone number and whether people can find you by email or phone. */
export async function updateContactSettings(patch: { phone?: string | null; find_by_email?: boolean; find_by_phone?: boolean }): Promise<Result<{ phone: string | null }>> {
  const { supabase, user } = await requireUser();
  const clean: Record<string, unknown> = {};
  if ("phone" in patch) {
    const raw = (patch.phone ?? "").trim();
    if (!raw) clean.phone = null;
    else {
      const e164 = toE164(raw);
      if (!e164) return { error: "Include your country code, for example +234 801 234 5678 or +1 301 555 0142." };
      clean.phone = e164;
    }
  }
  if (typeof patch.find_by_email === "boolean") clean.find_by_email = patch.find_by_email;
  if (typeof patch.find_by_phone === "boolean") clean.find_by_phone = patch.find_by_phone;
  const { data, error } = await supabase.from("profiles").update(clean).eq("id", user.id).select("phone").maybeSingle();
  if (error) return { error: friendly(error.message) };
  revalidatePath("/settings");
  revalidatePath("/community");
  return { ok: true, data: { phone: (data?.phone as string | null) ?? null } };
}

// ---------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------
export async function createGroup(name: string, description: string) {
  const n = name.trim();
  if (!n) return { error: "Give the group a name." } as const;
  return done(await rpc<string>("create_group", { name: n.slice(0, 80), description: description.trim().slice(0, 500) }), "/community");
}

export async function joinGroup(code: string) {
  return done(await rpc<string>("join_group", { code }), "/community");
}

export async function leaveGroup(id: string) {
  return done(await rpc("leave_group", { g: id }), "/community");
}

export async function updateGroup(id: string, name: string, description: string) {
  if (!name.trim()) return { error: "Give the group a name." } as const;
  return done(await rpc("update_group", { g: id, name: name.trim().slice(0, 80), description: description.trim().slice(0, 500) }), `/community/groups/${id}`, "/community");
}

export async function deleteGroup(id: string) {
  return done(await rpc("delete_group", { g: id }), "/community");
}

export async function newGroupCode(id: string) {
  return done(await rpc<string>("new_group_code", { g: id }), `/community/groups/${id}`);
}

export async function setMemberRole(id: string, member: string, role: "admin" | "member") {
  return done(await rpc("set_member_role", { g: id, member, new_role: role }), `/community/groups/${id}`);
}

export async function removeMember(id: string, member: string) {
  return done(await rpc("remove_member", { g: id, member }), `/community/groups/${id}`);
}

export async function createChallenge(id: string, input: { title: string; kind: ChallengeKind; target: number; start: string; end: string }) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!input.title.trim()) return { error: "Give the challenge a name." } as const;
  if (!iso.test(input.start) || !iso.test(input.end) || input.end < input.start) return { error: "The end date must be on or after the start date." } as const;
  if (!["weekly_days", "active_days", "notes"].includes(input.kind)) return { error: "Choose a kind of challenge." } as const;
  const target = Math.round(Number(input.target));
  if (!(target >= 1) || (input.kind === "weekly_days" && target > 7) || target > 1000) {
    return { error: input.kind === "weekly_days" ? "Choose between 1 and 7 days a week." : "Choose a goal between 1 and 1000." } as const;
  }
  return done(
    await rpc<string>("create_challenge", { g: id, title: input.title.trim().slice(0, 100), kind: input.kind, target, start_date: input.start, end_date: input.end }),
    `/community/groups/${id}`,
  );
}

export async function deleteChallenge(groupId: string, challengeId: string) {
  return done(await rpc("delete_challenge", { c: challengeId }), `/community/groups/${groupId}`);
}

export async function shareNote(groupId: string, noteId: string) {
  return done(await rpc("share_note", { g: groupId, n: noteId }), `/community/groups/${groupId}`, `/notes/${noteId}`);
}

export async function unshareNote(groupId: string, noteId: string) {
  return done(await rpc("unshare_note", { g: groupId, n: noteId }), `/community/groups/${groupId}`, `/notes/${noteId}`);
}

/** Groups you're in, and whether this note is shared to each (for the note's share menu). */
export async function noteSharing(noteId: string) {
  const { supabase, user } = await requireUser();
  const [groups, shared] = await Promise.all([
    supabase.from("group_members").select("groups(id, name)").eq("user_id", user.id),
    supabase.from("group_notes").select("group_id").eq("note_id", noteId),
  ]);
  const on = new Set((shared.data ?? []).map((r) => r.group_id));
  return (groups.data ?? [])
    .map((g) => g.groups as unknown as { id: string; name: string } | null)
    .filter((g): g is { id: string; name: string } => !!g)
    .map((g) => ({ ...g, shared: on.has(g.id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// Notifications: encouragements and emoji reactions (migration 20270101000001)
// ---------------------------------------------------------------------------
const notOn = (r: Result<unknown>, what: string) =>
  "error" in r && /schema cache|does not exist|could not find/i.test(r.error) ? { error: `${what} aren't switched on yet.` } : r;

export async function markNotificationsSeen() {
  const r = await rpc("mark_notifications_seen");
  if ("error" in r) await rpc("mark_encouragements_seen");
  revalidatePath("/home");
  revalidatePath("/notifications");
  return { ok: true as const };
}

export async function reactToEncouragement(id: string, emoji: string) {
  return done(notOn(await rpc("react_to_encouragement", { enc: id, emoji }), "Reactions"), "/notifications");
}
