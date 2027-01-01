import AsyncStorage from "@react-native-async-storage/async-storage";
import { File, Paths } from "expo-file-system";
import * as Notifications from "expo-notifications";
import { Share } from "react-native";
import { BUCKET } from "@shared/audio/config";
import type { Preferences } from "@shared/types";
import { signOut } from "./auth";
import { updateContactSettings } from "./community";
import { cached } from "./cache";
import { supabase } from "./supabase";

export type { Preferences } from "@shared/types";
export const DEFAULT_TRANSLATION = "eng_kjv";

async function user() {
  const { data } = await supabase.auth.getSession();
  const u = data.session?.user;
  if (!u) throw new Error("Please sign in again.");
  return u;
}

/** Settings and profile in one read; kept on the phone for offline viewing. */
export async function loadSettings() {
  const u = await user();
  return cached("settings", async () => {
    const [prefs, profile, shared] = await Promise.all([
      supabase.from("user_preferences").select("*").eq("user_id", u.id).maybeSingle(),
      supabase.from("profiles").select("full_name, phone, find_by_email, find_by_phone, friend_code").eq("id", u.id).maybeSingle(),
      supabase.from("group_notes").select("note_id", { count: "exact", head: true }).eq("shared_by", u.id),
    ]);
    return {
      email: u.email ?? "",
      prefs: (prefs.data ?? {}) as Partial<Preferences>,
      profile: (profile.data ?? { full_name: "", phone: null, find_by_email: true, find_by_phone: true, friend_code: null }) as {
        full_name: string; phone: string | null; find_by_email: boolean; find_by_phone: boolean; friend_code: string | null;
      },
      sharedCount: shared.count ?? 0,
    };
  });
}
export type SettingsData = Awaited<ReturnType<typeof loadSettings>>;

/** Same allowed keys and checks as the web's updatePreferences. */
export async function updatePreferences(patch: Partial<Preferences>) {
  const u = await user();
  const { error } = await supabase.from("user_preferences").update(patch).eq("user_id", u.id);
  if (error) throw new Error(error.message);
}

export async function updateName(fullName: string) {
  const u = await user();
  const name = fullName.trim().slice(0, 120);
  if (!name) throw new Error("Name can't be empty.");
  const { error } = await supabase.from("profiles").update({ full_name: name }).eq("id", u.id);
  if (error) throw new Error(error.message);
  await supabase.auth.updateUser({ data: { full_name: name } });
}

/** Re-checks the current password first, so a phone left unlocked can't change it. */
export async function changePassword(current: string, next: string, confirm: string) {
  const u = await user();
  if (next.length < 8) throw new Error("Use at least 8 characters.");
  if (next !== confirm) throw new Error("The new passwords don't match.");
  if (next === current) throw new Error("Choose a password you haven't used here.");
  const check = await supabase.auth.signInWithPassword({ email: u.email ?? "", password: current });
  if (check.error) throw new Error("Your current password isn't right.");
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) throw new Error(error.message);
}

/** Everything you own as JSON (same tables as the web's /api/export), handed to the share sheet. */
export async function exportData() {
  const u = await user();
  const tables = ["profiles", "user_preferences", "notes", "series", "topics", "note_topics", "scripture_references", "note_scriptures", "activity_logs", "ai_insights", "audio_recordings", "audio_segments", "transcripts", "progress_days", "progress_refs"];
  const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
  for (const t of tables) {
    const { data } = await supabase.from(t).select("*");
    out[t] = data ?? [];
  }
  const [friends, memberships, shared] = await Promise.all([
    supabase.from("friendships").select("*"),
    supabase.from("group_members").select("group_id, role, joined_at, groups(name)").eq("user_id", u.id),
    supabase.from("group_notes").select("group_id, note_id, shared_at").eq("shared_by", u.id),
  ]);
  out.friendships = friends.data ?? [];
  out.group_memberships = memberships.data ?? [];
  out.shared_notes = shared.data ?? [];
  const file = new File(Paths.cache, `scriptr-export-${new Date().toISOString().slice(0, 10)}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(out, null, 2));
  await Share.share({ url: file.uri, title: "Scriptr export" });
  return (out.notes as unknown[]).length;
}

/** Permanent: recordings first, then the account (the database cascades the rest). */
export async function deleteAccount(confirmation: string) {
  const u = await user();
  if (confirmation.trim().toLowerCase() !== (u.email ?? "").toLowerCase()) throw new Error("Type your email address exactly to confirm.");
  const { data } = await supabase.from("audio_segments").select("storage_path");
  const paths = (data ?? []).map((s) => s.storage_path as string);
  for (let i = 0; i < paths.length; i += 100) await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100));
  const { error } = await supabase.rpc("delete_own_account");
  if (error) throw new Error(error.message);
  await cancelReminder();
  await signOut();
}

/* ---------- daily reminder, scheduled on the phone (no server) ---------- */

const REMINDER = "scriptr:reminder";
export interface Reminder { on: boolean; hour: number; minute: number }
const DEFAULT_REMINDER: Reminder = { on: false, hour: 20, minute: 0 };

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function getReminder(): Promise<Reminder> {
  try { return { ...DEFAULT_REMINDER, ...JSON.parse((await AsyncStorage.getItem(REMINDER)) ?? "{}") }; } catch { return DEFAULT_REMINDER; }
}

async function cancelReminder() {
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}

/** Saves the choice and (re)schedules one repeating daily notification. Returns false if notifications are blocked. */
export async function setReminder(r: Reminder): Promise<boolean> {
  await cancelReminder();
  if (r.on) {
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) {
      await AsyncStorage.setItem(REMINDER, JSON.stringify({ ...r, on: false }));
      return false;
    }
    await Notifications.scheduleNotificationAsync({
      content: { title: "Time with the Word", body: "A few minutes in Scripture keeps your streak going." },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: r.hour, minute: r.minute },
    });
  }
  await AsyncStorage.setItem(REMINDER, JSON.stringify(r));
  return true;
}

export const timeLabel = (h: number, m: number) => `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;

/**
 * Start an email change. Supabase emails a confirmation link (to both addresses when secure
 * email change is on); the email only changes once it's confirmed.
 */
export async function changeEmail(next: string) {
  const email = next.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That email doesn't look right.");
  const u = await user();
  if (email === (u.email ?? "").toLowerCase()) throw new Error("That's already your email.");
  const web = process.env.EXPO_PUBLIC_API_URL ?? "";
  const { error } = await supabase.auth.updateUser({ email }, web ? { emailRedirectTo: `${web}/settings` } : undefined);
  if (error) throw new Error(/rate limit/i.test(error.message) ? "Too many tries. Wait a few minutes and try again." : error.message);
}

export type ProfileExtras = { bio: string; location: string; available: boolean; avatarUrl: string | null; photos: boolean };

/**
 * Bio, location and photo. Their columns come with migrations 20270101000002 and
 * 20270101000003; until those run they read as empty and the screens hide them.
 */
export async function loadProfileExtras(): Promise<ProfileExtras> {
  const u = await user();
  return cached("profile-extras", async () => {
    const full = await supabase.from("profiles").select("bio, location, avatar_url").eq("id", u.id).maybeSingle();
    if (!full.error) return { bio: full.data?.bio ?? "", location: full.data?.location ?? "", available: true, avatarUrl: full.data?.avatar_url ?? null, photos: true };
    const { data, error } = await supabase.from("profiles").select("bio, location").eq("id", u.id).maybeSingle();
    if (error) return { bio: "", location: "", available: false, avatarUrl: null, photos: false };
    return { bio: data?.bio ?? "", location: data?.location ?? "", available: true, avatarUrl: null, photos: false };
  });
}

const AVATARS = "avatars";

/** Upload a new profile photo (already cropped square by the picker), then drop the old file. */
export async function uploadAvatar(uri: string, mime = "image/jpeg") {
  const u = await user();
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const path = `${u.id}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const bytes = await new File(uri).arrayBuffer();
  if (bytes.byteLength > 2 * 1024 * 1024) throw new Error("That photo is too large. Try another one.");
  const up = await supabase.storage.from(AVATARS).upload(path, bytes, { contentType: mime, upsert: false });
  if (up.error) throw new Error(/bucket not found/i.test(up.error.message) ? "Profile photos aren't switched on yet." : up.error.message);
  const url = supabase.storage.from(AVATARS).getPublicUrl(path).data.publicUrl;
  const old = await supabase.from("profiles").select("avatar_url").eq("id", u.id).maybeSingle();
  const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", u.id);
  if (error) { await supabase.storage.from(AVATARS).remove([path]); throw new Error(error.message); }
  await removeAvatarFile(old.data?.avatar_url ?? null);
  return url;
}

/** Remove the profile photo; the profile goes back to showing an initial. */
export async function removeAvatar() {
  const u = await user();
  const old = await supabase.from("profiles").select("avatar_url").eq("id", u.id).maybeSingle();
  const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", u.id);
  if (error) throw new Error(error.message);
  await removeAvatarFile(old.data?.avatar_url ?? null);
}

async function removeAvatarFile(url: string | null) {
  const path = url?.split(`/${AVATARS}/`)[1];
  if (path) await supabase.storage.from(AVATARS).remove([decodeURIComponent(path)]);
}

/** Figma "YOU / edit profile": first and last name (stored together as full_name), location and bio. */
export async function saveProfileDetails(p: { first: string; last: string; phone: string; location: string; bio: string; extras: boolean }) {
  const name = `${p.first.trim()} ${p.last.trim()}`.trim();
  if (!p.first.trim()) throw new Error("Add your first name.");
  await updateName(name);
  await updateContactSettings({ phone: p.phone });
  if (!p.extras) return;
  const u = await user();
  const { error } = await supabase.from("profiles").update({
    bio: p.bio.trim().slice(0, 160) || null,
    location: p.location.trim().slice(0, 80) || null,
  }).eq("id", u.id);
  if (error) throw new Error(error.message);
}

/** Split a full name for the two name fields: first word, then the rest. */
export function splitName(full: string) {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

/** Profile stats that progress doesn't keep: days written this year and the first of them. */
export async function yearDays() {
  const from = `${new Date().getFullYear()}-01-01`;
  return cached(`year-days:${from}`, async () => {
    const { data, count, error } = await supabase.from("progress_days").select("day", { count: "exact" }).gte("day", from).order("day").limit(1);
    if (error) return { count: 0, since: null as string | null };
    return { count: count ?? 0, since: (data?.[0]?.day as string | undefined) ?? null };
  });
}

/** Notes you've shared to your groups, newest first. */
export async function mySharedNotes() {
  const u = await user();
  return cached("my-shared-notes", async () => {
    const { data, error } = await supabase
      .from("group_notes")
      .select("note_id, group_id, shared_at, notes:note_id(title, note_type), groups:group_id(name)")
      .eq("shared_by", u.id)
      .order("shared_at", { ascending: false })
      .limit(30);
    if (error) return [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (data ?? []).map((r: any) => ({
      noteId: r.note_id as string, groupId: r.group_id as string, at: r.shared_at as string,
      title: (r.notes?.title as string) || "Untitled", group: (r.groups?.name as string) ?? "",
    }));
  });
}

/** A Settings sheet another screen asked to open (Settings takes it when it comes into view). */
let pendingSheet: "reminders" | null = null;
export function openSettingsSheet(sheet: "reminders") { pendingSheet = sheet; }
export function takeSettingsSheet() { const s = pendingSheet; pendingSheet = null; return s; }
