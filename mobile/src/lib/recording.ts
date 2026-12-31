import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import { api } from "./api";
import { supabase } from "./supabase";

/** Same bucket, tables and paths as the web's audio mode, so recordings show up on both. */
const BUCKET = "recordings";
const MAX_BYTES = 25 * 1024 * 1024;
const MIME = "audio/mp4";

export interface Transcript { id: string; status: "queued" | "processing" | "ready" | "failed"; content: string | null; error: string | null }

/**
 * Uploads a finished phone recording as one segment and marks it ready.
 * Speech is recorded at 32 kbps, so 25 MB holds well over an hour.
 */
export async function uploadRecording(noteId: string, uri: string, durationMs: number, startedAt: string) {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new Error("You've been signed out. Sign in again to save this recording.");
  const bytes = await new File(uri).arrayBuffer();
  if (!bytes.byteLength) throw new Error("The recording was empty.");
  if (bytes.byteLength > MAX_BYTES) throw new Error("This recording is larger than the 25 MB limit.");

  const id = Crypto.randomUUID();
  const path = `${userId}/${id}/0.m4a`;
  const made = await supabase.from("audio_recordings").insert({ id, user_id: userId, note_id: noteId, mime_type: MIME, started_at: startedAt });
  if (made.error) throw new Error(made.error.message);
  const up = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: MIME, upsert: true });
  if (up.error) throw new Error("Upload failed. Check your connection and try again.");
  const seg = await supabase.from("audio_segments").insert({
    user_id: userId, recording_id: id, idx: 0, storage_path: path, duration_ms: Math.round(durationMs), size_bytes: bytes.byteLength, transcript: null,
  });
  if (seg.error) throw new Error(seg.error.message);
  const done = await supabase.from("audio_recordings").update({ status: "ready", duration_ms: Math.round(durationMs) }).eq("id", id);
  if (done.error) throw new Error(done.error.message);
  return id;
}

/** Starts the server transcription and waits for it to finish (it can take a minute or two). */
export async function transcribe(recordingId: string, onProgress?: (t: Transcript) => void): Promise<Transcript> {
  let { transcript } = await api<{ transcript: Transcript }>("/api/audio/transcribe", { method: "POST", body: { recordingId } });
  for (let i = 0; i < 180 && transcript && (transcript.status === "queued" || transcript.status === "processing"); i++) {
    onProgress?.(transcript);
    await new Promise((r) => setTimeout(r, 2500));
    ({ transcript } = await api<{ transcript: Transcript }>(`/api/audio/transcribe?recordingId=${recordingId}`));
  }
  if (!transcript) throw new Error("Transcription didn't start.");
  if (transcript.status === "failed") throw new Error(transcript.error ?? "Transcription failed.");
  return transcript;
}

export function clock(ms: number) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
