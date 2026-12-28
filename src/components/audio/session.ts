"use client";

import { createClient } from "@/lib/supabase/client";
import { ensureRecording, finishRecording, registerSegment, discardRecording } from "@/app/actions/audio";
import {
  AUDIO_BITS_PER_SECOND, BUCKET, CHUNK_MS, MAX_RECORDING_SECONDS, MAX_SEGMENT_BYTES, RECORDING_TYPES, SEGMENT_SECONDS,
  baseType, segmentPath,
} from "@/lib/audio/config";
import { localStore, type LocalRecording } from "./local-store";

export type RecorderState = "idle" | "requesting" | "recording" | "paused" | "saving" | "done" | "error";

export interface RecorderView {
  state: RecorderState;
  elapsedMs: number;
  level: number; // 0–1, for the input meter
  error: string | null;
  notice: string | null;
  uploading: boolean;
  uploadError: string | null;
}

/** Explains why recording couldn't start (PRD 12.6 / 23: permission denied, no mic, unsupported). */
export function micError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Microphone access is blocked. Allow it from the lock or settings icon next to the address bar (on a phone: Settings → your browser → Microphone), then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found. Connect one and try again.";
  if (name === "NotReadableError" || name === "AbortError") return "The microphone is being used by another app, or it stopped responding. Close other apps using it and try again.";
  return "Recording couldn't start in this browser.";
}

export function recordingSupport(): string | null {
  if (typeof window === "undefined") return null;
  if (!window.isSecureContext) return "Recording needs a secure (https) connection.";
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
    return "This browser can't record audio. Try a recent version of Chrome, Safari, Edge or Firefox.";
  return null;
}

function pickType() {
  return RECORDING_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

async function userId() {
  const { data } = await createClient().auth.getSession(); // cached locally; works offline
  const id = data.session?.user.id;
  if (!id) throw new Error("You've been signed out. Sign in again to save this recording.");
  return id;
}

/* ---------- upload (also used to recover recordings left on the device) ---------- */

const busy = new Map<string, Promise<boolean>>();

/**
 * Uploads every saved segment of a recording that isn't on the server yet,
 * then marks it finished if recording has stopped. Safe to call repeatedly.
 * Returns true once the recording is fully on the server.
 */
export function uploadPending(id: string, onError?: (msg: string) => void): Promise<boolean> {
  const running = busy.get(id);
  if (running) return running;
  const p = (async () => {
    const rec = await localStore.get(id);
    if (!rec) return true;
    const supabase = createClient();
    const made = await ensureRecording(rec.id, rec.noteId, rec.mime, rec.startedAt);
    if (!made.ok) throw new Error(made.error);
    for (const seg of rec.segments) {
      if (seg.uploaded) continue;
      if (!seg.final && !rec.stopped) continue; // still being recorded
      const { blob, chunks } = await localStore.segment(rec.id, seg.idx, rec.mime);
      if (!chunks) {
        seg.uploaded = true;
        continue;
      }
      const path = segmentPath(rec.userId, rec.id, seg.idx, rec.mime);
      const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: baseType(rec.mime), upsert: true });
      if (error) throw new Error(/payload too large|exceeded/i.test(error.message) ? "Part of this recording is larger than the 25 MB limit." : "Upload failed.");
      const reg = await registerSegment(rec.id, seg.idx, seg.durationMs ?? chunks * CHUNK_MS, blob.size);
      if (!reg.ok) throw new Error(reg.error);
      seg.uploaded = true;
      await localStore.put(rec);
      await localStore.dropSegment(rec.id, seg.idx);
    }
    if (!rec.stopped) return false;
    const done = await finishRecording(rec.id);
    if (!done.ok && done.error !== "The recording was empty.") throw new Error(done.error);
    await localStore.remove(rec.id);
    return true;
  })()
    .catch((e: unknown) => {
      onError?.(e instanceof Error && e.message !== "Upload failed." ? e.message : "Upload failed. Your recording is saved on this device and will be retried.");
      return false;
    })
    .finally(() => busy.delete(id));
  busy.set(id, p);
  return p;
}

/** Removes a recording from this device and the server (cancel, or discard an unsent one). */
export async function discardLocal(rec: LocalRecording) {
  await discardRecording(rec.id, rec.segments.map((s) => s.idx), rec.mime).catch(() => undefined);
  await localStore.remove(rec.id);
}

/* ---------- live recording ---------- */

export class RecordingSession {
  view: RecorderView = { state: "idle", elapsedMs: 0, level: 0, error: null, notice: null, uploading: false, uploadError: null };
  private listeners = new Set<() => void>();
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private rec: LocalRecording | null = null;
  private mime = "";
  private accumulated = 0; // ms recorded before the current run
  private runStart = 0; // performance.now() when the current run began; 0 while paused
  private segStart = 0; // elapsed ms when the current segment began
  private closeSegment: (() => void) | null = null;
  private segBytes = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private wakeLock: { release: () => Promise<void> } | null = null;
  private cancelled = false;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = 2000;
  private writes: Promise<unknown> = Promise.resolve();

  constructor(private noteId: string, private onSaved: () => void) {}

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<RecorderView>) {
    this.view = { ...this.view, ...patch };
    this.listeners.forEach((f) => f());
  }

  get active() {
    return this.view.state === "recording" || this.view.state === "paused" || this.view.state === "requesting";
  }

  /** True while the tab holds audio that isn't on the server yet. */
  get unsaved() {
    return this.active || this.view.state === "saving";
  }

  private elapsed() {
    return this.accumulated + (this.runStart ? performance.now() - this.runStart : 0);
  }

  async start() {
    const unsupported = recordingSupport();
    if (unsupported) return this.set({ state: "error", error: unsupported });
    this.set({ state: "requesting", error: null, notice: null, uploadError: null, elapsedMs: 0 });
    // Created now, while the click still counts as user input; otherwise browsers start it suspended.
    try {
      this.audioCtx = new AudioContext();
    } catch {
      this.audioCtx = null;
    }
    let uid: string;
    try {
      uid = await userId();
    } catch (e) {
      this.release();
      return this.set({ state: "error", error: (e as Error).message });
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      this.release();
      return this.set({ state: "error", error: micError(e) });
    }
    this.mime = pickType();
    if (!this.mime) {
      this.release();
      return this.set({ state: "error", error: "This browser can't record in a supported format (WebM, MP4 or Ogg)." });
    }
    this.cancelled = false;
    this.accumulated = 0;
    this.runStart = 0;
    this.rec = {
      id: crypto.randomUUID(), noteId: this.noteId, userId: uid, mime: baseType(this.mime),
      startedAt: new Date().toISOString(), heartbeat: Date.now(), stopped: false, segments: [],
    };
    try {
      await localStore.put(this.rec);
    } catch {
      this.notice("This browser won't let us keep a backup copy on the device, so keep the page open until the recording is saved.");
    }
    // The microphone vanishing (unplugged, taken by a call, OS interruption) ends the recording cleanly.
    this.stream.getAudioTracks().forEach((t) =>
      t.addEventListener("ended", () => {
        if (this.active) this.stop("The microphone stopped (it may have been disconnected or taken by another app). What was recorded is being saved.");
      }),
    );
    this.meter();
    this.wake();
    this.startSegment(0);
    this.runStart = performance.now();
    this.set({ state: "recording" });
    this.timer = setInterval(() => this.tick(), 250);
    // Make sure the server knows about it early, so a crash still leaves a trace to recover.
    ensureRecording(this.rec.id, this.noteId, this.rec.mime, this.rec.startedAt).catch(() => undefined);
  }

  private notice(msg: string) {
    this.set({ notice: msg });
  }

  private startSegment(idx: number) {
    const rec = this.rec!;
    const mr = new MediaRecorder(this.stream!, { mimeType: this.mime, audioBitsPerSecond: AUDIO_BITS_PER_SECOND });
    const begin = this.elapsed();
    let end: number | null = null;
    this.recorder = mr;
    this.segStart = begin;
    this.segBytes = 0;
    this.closeSegment = () => {
      end = this.elapsed();
      if (mr.state !== "inactive") mr.stop();
    };
    rec.segments.push({ idx, durationMs: null, final: false, uploaded: false });
    this.save();
    mr.ondataavailable = (e) => {
      if (!e.data.size || this.cancelled) return;
      this.segBytes += e.data.size;
      this.writes = this.writes.then(() => localStore.addChunk(rec.id, idx, e.data)).catch(() => undefined);
    };
    mr.onstop = () => {
      const seg = rec.segments.find((s) => s.idx === idx);
      if (seg) {
        seg.final = true;
        seg.durationMs = Math.max(0, Math.round((end ?? this.elapsed()) - begin));
      }
      if (this.cancelled) return;
      this.writes.then(() => this.save()).then(() => this.upload());
    };
    mr.onerror = () => {
      if (this.active) this.stop("Recording stopped unexpectedly. What was recorded is being saved.");
    };
    mr.start(CHUNK_MS);
  }

  /** Close the current segment and continue seamlessly in a new one. */
  private rollover() {
    const next = (this.rec!.segments.at(-1)?.idx ?? -1) + 1;
    this.closeSegment?.();
    this.startSegment(next);
  }

  private tick() {
    const ms = this.elapsed();
    if (this.rec) {
      this.rec.heartbeat = Date.now();
      if (Math.floor(ms / 1000) % 5 === 0) this.save();
    }
    if (this.view.state === "recording") {
      if (ms >= MAX_RECORDING_SECONDS * 1000) {
        this.stop(`Recordings can be up to ${MAX_RECORDING_SECONDS / 3600} hours, so this one was stopped and saved.`);
        return;
      }
      if (ms - this.segStart >= SEGMENT_SECONDS * 1000 || this.segBytes > MAX_SEGMENT_BYTES * 0.8) this.rollover();
    }
    this.set({ elapsedMs: ms, level: this.level() });
  }

  pause() {
    if (this.view.state !== "recording" || this.recorder?.state !== "recording") return;
    this.recorder.pause();
    this.accumulated = this.elapsed();
    this.runStart = 0;
    this.set({ state: "paused", elapsedMs: this.accumulated, level: 0 });
  }

  resume() {
    if (this.view.state !== "paused" || this.recorder?.state !== "paused") return;
    this.recorder.resume();
    this.runStart = performance.now();
    this.set({ state: "recording" });
  }

  stop(notice?: string) {
    if (!this.active || !this.rec) return;
    if (this.runStart) {
      this.accumulated = this.elapsed();
      this.runStart = 0;
    }
    this.rec.stopped = true;
    this.set({ state: "saving", uploading: true, level: 0, elapsedMs: this.accumulated, notice: notice ?? null });
    if (this.recorder && this.recorder.state !== "inactive") this.closeSegment?.();
    else this.writes.then(() => this.save()).then(() => this.upload());
    this.release();
  }

  async cancel() {
    this.cancelled = true;
    if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop();
    this.release();
    const rec = this.rec;
    this.rec = null;
    if (rec) await this.writes.then(() => discardLocal(rec));
    this.set({ state: "idle", elapsedMs: 0, level: 0, uploading: false, uploadError: null, notice: null });
  }

  private save() {
    if (this.rec && !this.cancelled) this.writes = this.writes.then(() => localStore.put(this.rec!)).catch(() => undefined);
    return this.writes;
  }

  /** Upload closed segments; when recording has stopped and all are uploaded, finish. */
  upload = async () => {
    const rec = this.rec;
    if (!rec || this.cancelled) return;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.set({ uploading: true });
    const finished = await uploadPending(rec.id, (msg) => this.set({ uploadError: msg }));
    if (this.cancelled || this.rec !== rec) return;
    if (finished) {
      this.retryDelay = 2000;
      this.rec = null;
      this.set({ state: "done", uploading: false, uploadError: null });
      this.onSaved();
      return;
    }
    const pending = rec.segments.some((s) => !s.uploaded && (s.final || rec.stopped));
    if (pending || rec.stopped) {
      this.retry = setTimeout(this.upload, this.retryDelay);
      this.retryDelay = Math.min(this.retryDelay * 2, 30_000);
    } else {
      this.set({ uploading: false, uploadError: null });
    }
  };

  /** Called when the page is leaving: flush what we have; the rest is recovered next visit. */
  dispose() {
    if (this.recorder && this.recorder.state !== "inactive") {
      try {
        this.recorder.requestData();
      } catch {
        /* ignore */
      }
    }
    this.release();
    if (this.timer) clearInterval(this.timer);
    if (this.retry) clearTimeout(this.retry);
    this.listeners.clear();
  }

  private release() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.audioCtx?.close().catch(() => undefined);
    this.audioCtx = null;
    this.analyser = null;
    this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
  }

  private meter() {
    try {
      if (!this.audioCtx) return;
      this.audioCtx.resume().catch(() => undefined);
      const src = this.audioCtx.createMediaStreamSource(this.stream!);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      src.connect(this.analyser);
    } catch {
      this.analyser = null; // the meter is optional
    }
  }

  private level() {
    if (!this.analyser || this.view.state !== "recording") return 0;
    const buf = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += ((v - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(sum / buf.length) * 4);
  }

  private async wake() {
    try {
      const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      this.wakeLock = (await wl?.request("screen")) ?? null; // keeps a phone from sleeping mid-sermon
    } catch {
      /* not supported or not allowed */
    }
  }
}
