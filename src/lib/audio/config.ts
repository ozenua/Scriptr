/** Audio mode settings shared by the browser and the server (PRD 12). */

export const BUCKET = "recordings";
/** Each segment is a standalone file, uploaded and transcribed on its own. */
export const SEGMENT_SECONDS = 600;
/** Longest single recording. */
export const MAX_RECORDING_SECONDS = 4 * 60 * 60;
/** Matches the bucket's file size limit (25 MB); speech at 32 kbps is ~2.4 MB per segment. */
export const MAX_SEGMENT_BYTES = 25 * 1024 * 1024;
export const AUDIO_BITS_PER_SECOND = 32_000;
/** Chunks are saved on the device this often, so an interruption loses at most this much. */
export const CHUNK_MS = 1000;

export const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

/** Formats we record in, best first. Chrome/Firefox/Edge: WebM/Opus; Safari: MP4/AAC. */
export const RECORDING_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export const baseType = (mime: string) => mime.split(";")[0].trim().toLowerCase();

export function extFor(mime: string) {
  const t = baseType(mime);
  if (t === "audio/mp4" || t === "audio/x-m4a" || t === "audio/aac") return "m4a";
  if (t === "audio/ogg") return "ogg";
  if (t === "audio/mpeg") return "mp3";
  if (t === "audio/wav" || t === "audio/x-wav") return "wav";
  return "webm";
}

export const segmentPath = (userId: string, recordingId: string, idx: number, mime: string) =>
  `${userId}/${recordingId}/${idx}.${extFor(mime)}`;

export function formatDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Whisper returns one run of text per segment; break it into readable paragraphs. */
export function paragraphs(text: string, sentencesPer = 5) {
  const sentences = (text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g))?.map((x) => x.trim()).filter(Boolean) ?? [];
  const out: string[] = [];
  for (let i = 0; i < sentences.length; i += sentencesPer) out.push(sentences.slice(i, i + sentencesPer).join(" ").trim());
  return out.filter(Boolean).join("\n\n");
}

export interface Recording {
  id: string;
  note_id: string;
  status: "recording" | "ready";
  mime_type: string;
  duration_ms: number;
  started_at: string;
  segments: { idx: number; duration_ms: number; size_bytes: number }[];
  transcript: Transcript | null;
}

export interface Transcript {
  id: string;
  recording_id: string;
  status: "queued" | "processing" | "ready" | "failed";
  content: string;
  edited: boolean;
  segments_done: number;
  segments_total: number;
  error: string | null;
  updated_at: string;
}

export const TRANSCRIPT_COLUMNS = "id, recording_id, status, content, edited, segments_done, segments_total, error, updated_at";
