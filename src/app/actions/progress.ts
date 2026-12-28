"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { BADGE_DEFS } from "@/lib/progress/compute";
import { normalizeProgressPrefs, type ProgressPrefs } from "@/lib/progress/prefs";

async function readPrefs() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("user_preferences").select("progress_preferences").eq("user_id", user.id).maybeSingle();
  return { supabase, user, prefs: normalizeProgressPrefs(data?.progress_preferences) };
}

async function writePrefs(next: ProgressPrefs) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("user_preferences").update({ progress_preferences: next }).eq("user_id", user.id);
  return error ? { error: error.message } : { ok: true as const };
}

export async function updateProgressSettings(patch: { weeklyGoal?: number; weekStart?: 0 | 1 }) {
  const { prefs } = await readPrefs();
  const next = normalizeProgressPrefs({ ...prefs, ...patch });
  const r = await writePrefs(next);
  revalidatePath("/", "layout");
  return r;
}

/** Remember that these badges have been celebrated, so they're announced only once. */
export async function markBadgesSeen(ids: string[]) {
  const known = new Set(BADGE_DEFS.map((b) => b.id));
  const { prefs } = await readPrefs();
  const seen = [...new Set([...prefs.seenBadges, ...ids.filter((id) => known.has(id))])];
  if (seen.length === prefs.seenBadges.length) return { ok: true as const };
  const r = await writePrefs({ ...prefs, seenBadges: seen });
  revalidatePath("/home");
  revalidatePath("/progress");
  return r;
}
