import { cached } from "./cache";
import { supabase } from "./supabase";

/** The passages written on most recently, newest first. */
export async function recentScriptures(limit = 10): Promise<string[]> {
  return cached(`recentScriptures:${limit}`, async () => {
    const { data, error } = await supabase.from("scripture_library").select("ref_key").order("last_referenced", { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => r.ref_key as string);
  });
}
