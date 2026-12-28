"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { deleteRecordingFiles, removeFiles } from "@/lib/audio/storage";
import {
  BUCKET, MAX_SEGMENT_BYTES, RECORDING_TYPES, TRANSCRIPT_COLUMNS, baseType, segmentPath, type Recording,
} from "@/lib/audio/config";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCEPTED = new Set([...RECORDING_TYPES.map(baseType), "audio/mpeg", "audio/wav", "audio/x-m4a", "audio/aac"]);

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function bad(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

/** Recordings of a note, with segment info and transcript, oldest first. */
export async function listRecordings(noteId: string): Promise<Recording[]> {
  if (!UUID.test(noteId)) return [];
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("audio_recordings")
    .select(`id, note_id, status, mime_type, duration_ms, started_at, segments:audio_segments(idx, duration_ms, size_bytes), transcript:transcripts(${TRANSCRIPT_COLUMNS})`)
    .eq("note_id", noteId)
    .order("started_at");
  return (data ?? []).map((r) => ({
    ...r,
    segments: [...(r.segments ?? [])].sort((a, b) => a.idx - b.idx),
    transcript: Array.isArray(r.transcript) ? (r.transcript[0] ?? null) : (r.transcript ?? null),
  })) as Recording[];
}

/** Creates the recording row if it doesn't exist yet (the id comes from the device). */
export async function ensureRecording(id: string, noteId: string, mime: string, startedAt: string): Promise<Result> {
  if (!UUID.test(id) || !UUID.test(noteId)) return bad("Invalid recording.");
  if (!ACCEPTED.has(baseType(mime))) return bad("Unsupported audio format. Supported: WebM, MP4/M4A, Ogg, MP3 and WAV.");
  const { supabase, user } = await requireUser();
  const { data: note } = await supabase.from("notes").select("id").eq("id", noteId).maybeSingle();
  if (!note) return bad("This note no longer exists, so the recording can't be attached to it.");
  const { error } = await supabase
    .from("audio_recordings")
    .upsert(
      { id, user_id: user.id, note_id: noteId, mime_type: baseType(mime), started_at: startedAt },
      { onConflict: "id", ignoreDuplicates: true },
    );
  return error ? bad(error.message) : { ok: true };
}

/** Records a segment the browser has uploaded to Storage. */
export async function registerSegment(recordingId: string, idx: number, durationMs: number, sizeBytes: number): Promise<Result> {
  if (!UUID.test(recordingId) || !Number.isInteger(idx) || idx < 0) return bad("Invalid segment.");
  if (sizeBytes > MAX_SEGMENT_BYTES) return bad("This part of the recording is too large to save.");
  const { supabase, user } = await requireUser();
  const { data: rec } = await supabase.from("audio_recordings").select("mime_type").eq("id", recordingId).maybeSingle();
  if (!rec) return bad("Recording not found.");
  const path = segmentPath(user.id, recordingId, idx, rec.mime_type);
  const { error } = await supabase.from("audio_segments").upsert(
    {
      user_id: user.id, recording_id: recordingId, idx, storage_path: path,
      duration_ms: Math.max(0, Math.round(durationMs)), size_bytes: Math.max(0, Math.round(sizeBytes)), transcript: null,
    },
    { onConflict: "recording_id,idx" },
  );
  return error ? bad(error.message) : { ok: true };
}

/** Marks a recording complete once every segment is uploaded. */
export async function finishRecording(recordingId: string): Promise<Result> {
  if (!UUID.test(recordingId)) return bad("Invalid recording.");
  const { supabase } = await requireUser();
  const { data: segs } = await supabase.from("audio_segments").select("duration_ms").eq("recording_id", recordingId);
  if (!segs?.length) {
    // Nothing usable was uploaded: drop the empty row rather than show a blank recording.
    await supabase.from("audio_recordings").delete().eq("id", recordingId);
    return bad("The recording was empty.");
  }
  const duration = segs.reduce((s, r) => s + (r.duration_ms ?? 0), 0);
  const { error } = await supabase.from("audio_recordings").update({ status: "ready", duration_ms: duration }).eq("id", recordingId);
  return error ? bad(error.message) : { ok: true };
}

/** Short-lived URLs for playing a recording's segments, in order. */
export async function playbackUrls(recordingId: string): Promise<Result<{ urls: string[] }>> {
  if (!UUID.test(recordingId)) return bad("Invalid recording.");
  const { supabase } = await requireUser();
  const { data: segs } = await supabase.from("audio_segments").select("storage_path").eq("recording_id", recordingId).order("idx");
  if (!segs?.length) return bad("This recording has no audio yet.");
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(segs.map((s) => s.storage_path), 60 * 60);
  if (error || !data) return bad("Couldn't load the audio. Check your connection and try again.");
  if (data.some((d) => !d.signedUrl)) return bad("Part of this recording is missing from storage.");
  return { ok: true, urls: data.map((d) => d.signedUrl as string) };
}

export async function deleteRecording(recordingId: string): Promise<Result> {
  if (!UUID.test(recordingId)) return bad("Invalid recording.");
  const { supabase } = await requireUser();
  await deleteRecordingFiles(supabase, { recordingId });
  const { error } = await supabase.from("audio_recordings").delete().eq("id", recordingId);
  return error ? bad(error.message) : { ok: true };
}

/** Removes a recording that was cancelled or abandoned before it finished. */
export async function discardRecording(recordingId: string, idxs: number[], mime: string): Promise<Result> {
  if (!UUID.test(recordingId)) return bad("Invalid recording.");
  const { supabase, user } = await requireUser();
  // Files may have been uploaded without a row yet, so remove by path as well.
  await removeFiles(supabase, idxs.map((i) => segmentPath(user.id, recordingId, i, mime)));
  await deleteRecordingFiles(supabase, { recordingId });
  await supabase.from("audio_recordings").delete().eq("id", recordingId);
  return { ok: true };
}

export async function deleteAllRecordings(): Promise<Result> {
  const { supabase } = await requireUser();
  await deleteRecordingFiles(supabase);
  const { error } = await supabase.from("audio_recordings").delete().not("id", "is", null);
  revalidatePath("/settings");
  return error ? bad(error.message) : { ok: true };
}

export async function audioUsage() {
  const { supabase } = await requireUser();
  const [{ data: segs }, { count }] = await Promise.all([
    supabase.from("audio_segments").select("size_bytes"),
    supabase.from("audio_recordings").select("id", { count: "exact", head: true }),
  ]);
  return { bytes: (segs ?? []).reduce((s, r) => s + Number(r.size_bytes ?? 0), 0), recordings: count ?? 0 };
}

/* ---------- transcripts ---------- */

export async function saveTranscript(transcriptId: string, content: string): Promise<Result> {
  if (!UUID.test(transcriptId)) return bad("Invalid transcript.");
  if (content.length > 2_000_000) return bad("The transcript is too long to save.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("transcripts").update({ content, edited: true }).eq("id", transcriptId).eq("status", "ready");
  return error ? bad(error.message) : { ok: true };
}

/** Deletes a transcript; the recording and the note are kept. */
export async function deleteTranscript(transcriptId: string): Promise<Result> {
  if (!UUID.test(transcriptId)) return bad("Invalid transcript.");
  const { supabase } = await requireUser();
  const { data: t } = await supabase.from("transcripts").select("recording_id").eq("id", transcriptId).maybeSingle();
  if (t) await supabase.from("audio_segments").update({ transcript: null }).eq("recording_id", t.recording_id);
  const { error } = await supabase.from("transcripts").delete().eq("id", transcriptId);
  return error ? bad(error.message) : { ok: true };
}
