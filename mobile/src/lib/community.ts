import { loadCommunity as loadShared, loadGroup as loadGroupShared, type PersonProgress } from "@/lib/community/data";
import type { ChallengeKind } from "@shared/community/challenges";
import { cached } from "./cache";
import { localISO } from "./notes";
import { supabase } from "./supabase";

export type { Friend, GroupMember, SharedNote } from "@/lib/community/data";
export type { Challenge, ChallengeKind } from "@shared/community/challenges";
export { challengeStatus, describeChallenge, groupShare, KIND_LABEL, scoreChallenge } from "@shared/community/challenges";
export { firstName, initials } from "@shared/community/names";

/** Progress per person, as a plain object so it can be saved for offline use. */
export type ProgressById = Record<string, PersonProgress>;

async function me() {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("Please sign in again.");
  return id;
}

/** Everything on the Community tab: friends, requests, groups with their members and challenges. Null before the backend is set up. */
export async function loadCommunity() {
  const userId = await me();
  return cached("community", async () => {
    const c = await loadShared(supabase, userId);
    if (!c) return null;
    return { ...c, progress: Object.fromEntries(c.progress) as ProgressById, me: userId, today: localISO() };
  });
}
export type Community = NonNullable<Awaited<ReturnType<typeof loadCommunity>>>;

/** One group: members, challenges, shared notes. Null if it's gone or you're not in it. */
export async function loadGroup(id: string) {
  const userId = await me();
  return cached(`group:${id}`, async () => {
    const g = await loadGroupShared(supabase, id);
    if (!g) return null;
    return { ...g, progress: Object.fromEntries(g.progress) as ProgressById, me: userId, today: localISO() };
  });
}
export type GroupDetail = NonNullable<Awaited<ReturnType<typeof loadGroup>>>;

/* ---------- actions (the same database functions the web calls) ---------- */

/** Turn database errors into something a person can act on (same wording as the web). */
function friendly(message: string) {
  const m = message.toLowerCase();
  if (m.includes("not authenticated")) return "Please sign in again.";
  if (m.includes("failed to fetch") || m.includes("network request failed")) return "You're offline. Try again when you're connected.";
  if (m.includes("check constraint") && m.includes("group_challenges")) return "Check the challenge dates and goal.";
  if (m.includes("phone")) return "That phone number doesn't look right.";
  return message.charAt(0).toUpperCase() + message.slice(1) + (message.endsWith(".") ? "" : ".");
}

async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(friendly(error.message));
  return data as T;
}

export interface Match {
  id: string;
  full_name: string;
  matched_by: "email" | "phone";
  matched_value: string;
  relation: "none" | "friend" | "requested" | "incoming";
}

/** Look someone up by exact email (nothing is stored). */
export async function findByEmail(email: string) {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error("Enter a full email address.");
  return rpc<Match[]>("find_people", { emails: [e], phones: [] });
}

export const requestFriend = (id: string) => rpc<string>("request_friend", { target: id });
export const respondFriend = (id: string, accept: boolean) => rpc("respond_friend", { other: id, accept });
export const removeFriend = (id: string) => rpc("remove_friend", { other: id });
export const addFriendByCode = (code: string) => rpc<string>("add_friend_by_code", { code: code.trim() });
export const newFriendCode = () => rpc<string>("new_friend_code");

export async function createGroup(name: string, description: string) {
  const n = name.trim();
  if (!n) throw new Error("Give the group a name.");
  return rpc<string>("create_group", { name: n.slice(0, 80), description: description.trim().slice(0, 500) });
}
export const joinGroup = (code: string) => rpc<string>("join_group", { code: code.trim() });
export const leaveGroup = (id: string) => rpc("leave_group", { g: id });
export const deleteGroup = (id: string) => rpc("delete_group", { g: id });
export const newGroupCode = (id: string) => rpc<string>("new_group_code", { g: id });
export const setMemberRole = (id: string, member: string, role: "admin" | "member") => rpc("set_member_role", { g: id, member, new_role: role });
export const removeMember = (id: string, member: string) => rpc("remove_member", { g: id, member });

export async function updateGroup(id: string, name: string, description: string) {
  if (!name.trim()) throw new Error("Give the group a name.");
  return rpc("update_group", { g: id, name: name.trim().slice(0, 80), description: description.trim().slice(0, 500) });
}

export async function createChallenge(groupId: string, input: { title: string; kind: ChallengeKind; target: number; start: string; end: string }) {
  if (!input.title.trim()) throw new Error("Give the challenge a name.");
  if (input.end < input.start) throw new Error("The end date must be on or after the start date.");
  const target = Math.round(Number(input.target));
  if (!(target >= 1) || (input.kind === "weekly_days" && target > 7) || target > 1000) {
    throw new Error(input.kind === "weekly_days" ? "Choose between 1 and 7 days a week." : "Choose a goal between 1 and 1000.");
  }
  return rpc<string>("create_challenge", { g: groupId, title: input.title.trim().slice(0, 100), kind: input.kind, target, start_date: input.start, end_date: input.end });
}
export const deleteChallenge = (challengeId: string) => rpc("delete_challenge", { c: challengeId });

export const shareNote = (groupId: string, noteId: string) => rpc("share_note", { g: groupId, n: noteId });
export const unshareNote = (groupId: string, noteId: string) => rpc("unshare_note", { g: groupId, n: noteId });

/** Groups you're in, and whether this note is shared to each (the note's share sheet). */
export async function noteSharing(noteId: string) {
  const userId = await me();
  const [groups, shared] = await Promise.all([
    supabase.from("group_members").select("groups(id, name)").eq("user_id", userId),
    supabase.from("group_notes").select("group_id").eq("note_id", noteId),
  ]);
  if (groups.error) throw new Error(friendly(groups.error.message));
  const on = new Set((shared.data ?? []).map((r) => r.group_id as string));
  return (groups.data ?? [])
    .map((g) => g.groups as unknown as { id: string; name: string } | null)
    .filter((g): g is { id: string; name: string } => !!g)
    .map((g) => ({ ...g, shared: on.has(g.id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Who can find you, and your phone number (Settings › Privacy). */
export async function updateContactSettings(patch: { phone?: string | null; find_by_email?: boolean; find_by_phone?: boolean }) {
  const userId = await me();
  const clean: Record<string, unknown> = {};
  if ("phone" in patch) {
    const raw = (patch.phone ?? "").replace(/[\s()-]/g, "");
    if (!raw) clean.phone = null;
    else if (/^\+[1-9]\d{7,14}$/.test(raw)) clean.phone = raw;
    else throw new Error("Include your country code, for example +234 801 234 5678 or +1 301 555 0142.");
  }
  if (typeof patch.find_by_email === "boolean") clean.find_by_email = patch.find_by_email;
  if (typeof patch.find_by_phone === "boolean") clean.find_by_phone = patch.find_by_phone;
  const { error } = await supabase.from("profiles").update(clean).eq("id", userId);
  if (error) throw new Error(friendly(error.message));
}

/** Links people open to add you or join a group (the web handles them, and offers the app). */
export function inviteLink(kind: "friend" | "group", code: string) {
  const web = process.env.EXPO_PUBLIC_API_URL ?? "";
  return kind === "friend" ? `${web}/community/invite/${code}` : `${web}/community/join/${code}`;
}

/** Stable avatar colour per person, from the design's palette. */
const PALETTE = ["#ff7c50", "#a150ff", "#02a6ff", "#1a1a1a", "#2fb36d", "#e2a400"];
export function avatarColor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/* ---------- encouragements (migration 20261231000001) ---------- */

export interface Encouragement { id: string; sender: string; sender_name: string; message: string; created_at: string; seen_at: string | null }

/** Received nudges. Empty until the encouragements migration is applied. */
export async function myEncouragements(): Promise<Encouragement[]> {
  const { data, error } = await supabase.rpc("my_encouragements");
  if (error) return [];
  return (data ?? []) as Encouragement[];
}
export async function sendEncouragement(id: string, message: string) {
  try {
    return await rpc<string>("send_encouragement", { target: id, message: message.trim() });
  } catch (e) {
    if (e instanceof Error && /schema cache|does not exist|could not find/i.test(e.message)) throw new Error("Encouragements aren't switched on yet.");
    throw e;
  }
}
export const markEncouragementsSeen = () => supabase.rpc("mark_encouragements_seen").then(() => undefined);

/* ---------- notifications (migration 20270101000001) ---------- */

export const REACTIONS = ["🙏", "❤️", "🙌", "😊", "🔥"] as const;
export type Reaction = (typeof REACTIONS)[number];

/** An encouragement you received, or a friend's reaction to one you sent. */
export interface AppNotification {
  id: string;
  kind: "encouragement" | "reaction";
  person: string;
  person_name: string;
  message: string;
  reaction: Reaction | null;
  created_at: string;
  unread: boolean;
}

const missing = (e: { message?: string } | null) => !!e && /schema cache|does not exist|could not find/i.test(e.message ?? "");

/** Newest first. Before the reactions migration runs, falls back to received encouragements. */
export async function myNotifications(): Promise<AppNotification[]> {
  const { data, error } = await supabase.rpc("my_notifications");
  if (!error) return (data ?? []) as AppNotification[];
  if (!missing(error)) throw new Error(error.message);
  return (await myEncouragements()).map((e) => ({
    id: e.id, kind: "encouragement", person: e.sender, person_name: e.sender_name, message: e.message, reaction: null, created_at: e.created_at, unread: !e.seen_at,
  }));
}

export async function reactToEncouragement(id: string, emoji: Reaction) {
  try {
    await rpc("react_to_encouragement", { enc: id, emoji });
  } catch (e) {
    if (e instanceof Error && missing(e)) throw new Error("Reactions aren't switched on yet.");
    throw e;
  }
}

export async function markNotificationsSeen() {
  const { error } = await supabase.rpc("mark_notifications_seen");
  if (missing(error)) await markEncouragementsSeen();
}

/** "just now", "3h ago", "yesterday", "12 Dec". */
export function sentAgo(iso: string, now = new Date()) {
  const mins = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  if (hours < 48) return "yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/* ---------- report and block (migration 20270102000001) ---------- */

export const REPORT_REASONS = [
  { key: "spam", label: "Spam" },
  { key: "harassment", label: "Bullying or harassment" },
  { key: "hate", label: "Hate speech" },
  { key: "sexual", label: "Sexual content" },
  { key: "violence", label: "Violence or threats" },
  { key: "false", label: "False or misleading" },
  { key: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["key"];
export interface ReportTarget { kind: "note" | "person" | "group"; id: string; group?: string | null; name: string }

export const reportContent = (t: ReportTarget, reason: ReportReason, details: string) =>
  rpc<string>("report_content", { kind: t.kind, target: t.id, grp: t.group ?? null, reason, details: details.trim() || null });

/** Hides their shared notes and encouragements from you (and yours from them) and ends any friendship. */
export const blockUser = (id: string) => rpc("block_user", { target: id });
export const unblockUser = (id: string) => rpc("unblock_user", { target: id });
export interface Blocked { id: string; full_name: string; blocked_at: string }
export async function myBlocks(): Promise<Blocked[]> {
  const { data, error } = await supabase.rpc("my_blocks");
  if (error) return [];
  return (data ?? []) as Blocked[];
}
