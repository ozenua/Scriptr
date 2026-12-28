import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { localToday } from "@/lib/queries";
import { computeProgress, type ProgressDay, type ProgressRef } from "./compute";
import { normalizeProgressPrefs, type ProgressPrefs } from "./prefs";

/** Load the signed-in user's progress. RLS limits both tables to their own rows. */
export async function loadProgress(supabase: SupabaseClient, userId: string) {
  const [{ data: prefsRow }, days, refs] = await Promise.all([
    supabase.from("user_preferences").select("timezone, progress_preferences").eq("user_id", userId).maybeSingle(),
    supabase.from("progress_days").select("day, notes_created, notes_updated, sermons_created, studies_created").order("day").limit(20000),
    supabase.from("progress_refs").select("ref_key, book, first_day").limit(20000),
  ]);
  // Tables not created yet (progress migration not applied): show nothing rather than break the page.
  if (days.error || refs.error) {
    const missing = /schema cache|does not exist/i.test(days.error?.message ?? refs.error?.message ?? "");
    if (missing) return null;
    throw new Error((days.error ?? refs.error)!.message);
  }
  const prefs: ProgressPrefs = normalizeProgressPrefs(prefsRow?.progress_preferences);
  const today = localToday(prefsRow?.timezone ?? "UTC");
  const progress = computeProgress((days.data ?? []) as ProgressDay[], (refs.data ?? []) as ProgressRef[], today, prefs);
  const seen = new Set(prefs.seenBadges);
  const fresh = progress.badges.filter((b) => b.earnedOn && !seen.has(b.id));
  return { progress, prefs, fresh };
}
