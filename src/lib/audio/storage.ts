import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET } from "./config";

export async function removeFiles(supabase: SupabaseClient, paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100));
}

/**
 * Deletes the stored audio files of some recordings (rows are left to the
 * caller; deleting a recording or its note cascades to segments/transcripts).
 * With no filter, every recording of the signed-in user (RLS scopes it).
 */
export async function deleteRecordingFiles(supabase: SupabaseClient, filter: { recordingId?: string; noteIds?: string[] } = {}) {
  if (filter.noteIds && !filter.noteIds.length) return;
  let q = supabase.from("audio_segments").select("storage_path, recording:audio_recordings!inner(note_id)");
  if (filter.recordingId) q = q.eq("recording_id", filter.recordingId);
  else if (filter.noteIds) q = q.in("recording.note_id", filter.noteIds);
  const { data } = await q;
  await removeFiles(supabase, (data ?? []).map((s) => s.storage_path as string));
}
