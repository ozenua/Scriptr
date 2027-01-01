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

/** Edit profile: name (profile + sign-in metadata) and phone (+E.164, or empty to remove). */
export async function saveProfile(patch: { name: string; phone: string }) {
  await updateName(patch.name);
  await updateContactSettings({ phone: patch.phone });
}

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
