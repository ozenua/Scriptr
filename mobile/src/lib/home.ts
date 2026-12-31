import { supabase } from "./supabase";

/** The passages written on most recently, newest first. */
export async function recentScriptures(limit = 10): Promise<string[]> {
  const { data } = await supabase.from("scripture_library").select("ref_key").order("last_referenced", { ascending: false }).limit(limit);
  return (data ?? []).map((r) => r.ref_key as string);
}
