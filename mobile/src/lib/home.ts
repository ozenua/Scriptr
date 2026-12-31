import { computeProgress, earnedBadges, type Badge, type ProgressDay, type ProgressRef } from "@/lib/progress/compute";
import { normalizeProgressPrefs } from "@/lib/progress/prefs";
import { localISO } from "./notes";
import { supabase } from "./supabase";

/** Which of these notes have a finished AI summary (shows the Summary chip). */
export async function summarisedIds(noteIds: string[]): Promise<Set<string>> {
  if (!noteIds.length) return new Set();
  const { data } = await supabase.from("ai_insights").select("target_id").eq("scope", "note_summary").eq("status", "ready").in("target_id", noteIds);
  return new Set((data ?? []).map((r) => r.target_id as string));
}

/** The passages written on most recently, newest first. */
export async function recentScriptures(limit = 10): Promise<string[]> {
  const { data } = await supabase.from("scripture_library").select("ref_key").order("last_referenced", { ascending: false }).limit(limit);
  return (data ?? []).map((r) => r.ref_key as string);
}

/**
 * Earned badges, newest first, computed with the web's own badge rules from the
 * same progress tables. Returns [] if the progress tables aren't set up.
 */
export async function earned(): Promise<Badge[]> {
  const [prefs, days, refs] = await Promise.all([
    supabase.from("user_preferences").select("progress_preferences").maybeSingle(),
    supabase.from("progress_days").select("day, notes_created, notes_updated, sermons_created, studies_created").order("day").limit(20000),
    supabase.from("progress_refs").select("ref_key, book, first_day").limit(20000),
  ]);
  if (days.error || refs.error) return [];
  const progress = computeProgress((days.data ?? []) as ProgressDay[], (refs.data ?? []) as ProgressRef[], localISO(), normalizeProgressPrefs(prefs.data?.progress_preferences));
  return earnedBadges(progress.badges);
}
