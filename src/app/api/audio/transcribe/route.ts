import { after, NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { BUCKET, TRANSCRIPT_COLUMNS, paragraphs, type Transcript } from "@/lib/audio/config";
import { TranscribeError, WHISPER_MODEL, transcribeAudio, whisperReady } from "@/lib/audio/whisper";

/**
 * Transcription (PRD 12.4). POST queues a recording and returns at once; the
 * segments are transcribed one by one after the response. Each segment's text
 * is saved as it finishes, so a retry after a failure resumes where it stopped.
 * GET returns the transcript for polling.
 */
export const maxDuration = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A "processing" transcript older than this is treated as abandoned and may be restarted. */
const STALE_MS = 6 * 60 * 1000;

async function auth() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

export async function GET(req: NextRequest) {
  const { supabase, user } = await auth();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = req.nextUrl.searchParams.get("recordingId") ?? "";
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid recording." }, { status: 400 });
  const { data } = await supabase.from("transcripts").select(TRANSCRIPT_COLUMNS).eq("recording_id", id).maybeSingle();
  return NextResponse.json({ transcript: data ?? null });
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await auth();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const id = body?.recordingId;
  if (typeof id !== "string" || !UUID.test(id)) return NextResponse.json({ error: "Invalid recording." }, { status: 400 });
  if (!whisperReady()) return NextResponse.json({ error: "Transcription isn't set up on this server yet." }, { status: 503 });

  const { data: rec } = await supabase.from("audio_recordings").select("id, status").eq("id", id).maybeSingle();
  if (!rec) return NextResponse.json({ error: "Recording not found." }, { status: 404 });
  if (rec.status !== "ready") return NextResponse.json({ error: "Finish uploading the recording first." }, { status: 409 });

  const { data: existing } = await supabase
    .from("transcripts")
    .select(`${TRANSCRIPT_COLUMNS}, started_at`)
    .eq("recording_id", id)
    .maybeSingle<Transcript & { started_at: string }>();
  const busy = existing && (existing.status === "queued" || existing.status === "processing") && Date.now() - new Date(existing.started_at).getTime() < STALE_MS;
  if (busy) return NextResponse.json({ transcript: existing, started: false });
  if (existing?.status === "ready") return NextResponse.json({ transcript: existing, started: false });

  const { count } = await supabase.from("audio_segments").select("id", { count: "exact", head: true }).eq("recording_id", id);
  const { data: t, error } = await supabase
    .from("transcripts")
    .upsert(
      { user_id: user.id, recording_id: id, status: "queued", error: null, segments_total: count ?? 0, started_at: new Date().toISOString(), finished_at: null },
      { onConflict: "recording_id" },
    )
    .select(TRANSCRIPT_COLUMNS)
    .single();
  if (error || !t) return NextResponse.json({ error: error?.message ?? "Couldn't start." }, { status: 500 });

  after(() => run(supabase, id, t.id));
  return NextResponse.json({ transcript: t, started: true });
}

async function run(supabase: SupabaseClient, recordingId: string, transcriptId: string) {
  const update = (patch: Record<string, unknown>) => supabase.from("transcripts").update(patch).eq("id", transcriptId);
  try {
    const { data: segs } = await supabase
      .from("audio_segments")
      .select("id, idx, storage_path, transcript")
      .eq("recording_id", recordingId)
      .order("idx");
    const list = segs ?? [];
    let done = list.filter((s) => s.transcript !== null).length;
    await update({ status: "processing", segments_total: list.length, segments_done: done });

    for (const s of list) {
      if (s.transcript !== null) continue;
      const { data: file, error } = await supabase.storage.from(BUCKET).download(s.storage_path);
      if (error || !file) throw new TranscribeError("Part of the recording couldn't be read from storage. Try again.");
      const text = await transcribeAudio(await file.arrayBuffer());
      s.transcript = text;
      await supabase.from("audio_segments").update({ transcript: text }).eq("id", s.id);
      await update({ segments_done: ++done });
    }

    const content = list.map((s) => paragraphs(s.transcript ?? "")).filter(Boolean).join("\n\n");
    await update({
      status: "ready", content: content || "(No speech was detected in this recording.)", edited: false,
      model: WHISPER_MODEL, error: null, finished_at: new Date().toISOString(),
    });
  } catch (e) {
    const message = e instanceof TranscribeError ? e.message : "Transcription failed. Your recording is safe; try again.";
    if (!(e instanceof TranscribeError)) console.error("[transcribe] failed", recordingId, e);
    await update({ status: "failed", error: message, finished_at: new Date().toISOString() });
  }
}
