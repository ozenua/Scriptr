import { computeProgress, type Badge, type Progress, type ProgressDay, type ProgressRef } from "@/lib/progress/compute";
import { familyOf } from "@/lib/progress/badge-info";
import { normalizeProgressPrefs, type ProgressPrefs } from "@/lib/progress/prefs";
import { cached } from "./cache";
import { isOnline } from "./net";
import { localISO } from "./notes";
import { supabase } from "./supabase";

export type LoadedProgress = { progress: Progress; prefs: ProgressPrefs; fresh: Badge[] };

/**
 * The signed-in user's progress, computed with the web's own rules from the same
 * tables (RLS keeps them to the user's rows). Null if the progress tables aren't set up.
 * `fresh` is the badges earned since the user last saw them celebrated.
 */
export async function loadProgress(): Promise<LoadedProgress | null> {
  // The rows are saved for offline use; streaks are worked out fresh, from today's date.
  const rows = await cached("progressRows", async () => {
    const [prefsRow, days, refs] = await Promise.all([
      supabase.from("user_preferences").select("progress_preferences").maybeSingle(),
      supabase.from("progress_days").select("day, notes_created, notes_updated, sermons_created, studies_created").order("day").limit(20000),
      supabase.from("progress_refs").select("ref_key, book, first_day").limit(20000),
    ]);
    if (days.error || refs.error) {
      if (!isOnline()) throw new Error("offline");
      return null; // the progress tables aren't set up
    }
    return { prefs: prefsRow.data?.progress_preferences ?? null, days: (days.data ?? []) as ProgressDay[], refs: (refs.data ?? []) as ProgressRef[] };
  });
  if (!rows) return null;
  const prefs = normalizeProgressPrefs(rows.prefs);
  const progress = computeProgress(rows.days, rows.refs, localISO(), prefs);
  const seen = new Set(prefs.seenBadges);
  const fresh = progress.badges.filter((b) => b.earnedOn && !seen.has(b.id));
  return { progress, prefs, fresh };
}

/** How much was written on each day in a range (creates and edits), for the activity grid. */
export function activityCounts(from: string, to: string): Promise<Record<string, number>> {
  return cached(`activity:${from}`, async () => {
    const { data, error } = await supabase.from("activity_logs").select("activity_date").gte("activity_date", from).lte("activity_date", to).limit(10000);
    if (error) throw new Error(error.message);
    const counts: Record<string, number> = {};
    for (const r of data ?? []) counts[r.activity_date as string] = (counts[r.activity_date as string] ?? 0) + 1;
    return counts;
  });
}

/** Remember these badges were celebrated, so each is announced once (same field the web uses). */
export async function markBadgesSeen(ids: string[]) {
  const { data } = await supabase.from("user_preferences").select("user_id, progress_preferences").maybeSingle();
  if (!data) return;
  const prefs = normalizeProgressPrefs(data.progress_preferences);
  const seen = [...new Set([...prefs.seenBadges, ...ids])];
  if (seen.length === prefs.seenBadges.length) return;
  await supabase.from("user_preferences").update({ progress_preferences: { ...prefs, seenBadges: seen } }).eq("user_id", data.user_id);
}

/** "9 days to go", "2 weeks to go", "40 notes to go": what's left for a locked badge, in its own unit. */
export function toGo(b: Badge) {
  const n = Math.max(0, b.target - b.current);
  const unit: Record<string, [string, string]> = {
    streak: ["day", "days"], days: ["day", "days"], rhythm: ["week", "weeks"],
    notes: ["note", "notes"], sermons: ["sermon", "sermons"], studies: ["study", "studies"],
    refs: ["scripture", "scriptures"],
  };
  const [one, many] = unit[familyOf(b.id)] ?? ["book", "books"];
  return `${n} ${n === 1 ? one : many} to go`;
}
