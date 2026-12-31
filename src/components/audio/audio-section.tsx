"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle, BookOpen, Check, Copy, FileText, Loader2, Mic, Pause, Play, RotateCcw, Square, Trash2, Upload, X,
} from "lucide-react";
import { Button, cx } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm";
import { usePrefs } from "@/components/prefs";
import { updatePreferences } from "@/app/actions/settings";
import { addNoteScripture } from "@/app/actions/notes";
import {
  deleteRecording, deleteTranscript, listRecordings, playbackUrls, saveTranscript,
} from "@/app/actions/audio";
import { PLAYBACK_RATES, formatDuration, type Recording, type Transcript } from "@/lib/audio/config";
import { findScriptureRefs, formatRef, uniqueRefs } from "@/lib/scripture/parse";
import { normalizeSpokenRefs } from "@/lib/scripture/spoken";
import type { NoteScripture as NoteScriptureRow } from "@/lib/types";
import { localStore, type LocalRecording } from "./local-store";
import { RecordingSession, discardLocal, recordingSupport, uploadPending } from "./session";

const ORPHAN_MS = 15_000; // a local recording with no heartbeat for this long isn't being handled by any tab

/**
 * Audio mode for one note (PRD 12): record, recover unsent recordings,
 * play, transcribe and manage transcripts. Never edits the note by itself.
 */
export function AudioSection({
  noteId, autoOpen, onInsert, onScriptures,
}: {
  noteId: string;
  autoOpen?: boolean;
  onInsert: (text: string) => void;
  onScriptures: (rows: NoteScriptureRow[]) => void;
}) {
  const [recordings, setRecordings] = useState<Recording[] | null>(null);
  const [orphans, setOrphans] = useState<LocalRecording[]>([]);
  const [open, setOpen] = useState(!!autoOpen);
  const refresh = useCallback(async () => {
    setRecordings(await listRecordings(noteId));
    if (localStore.available()) {
      const local = await localStore.forNote(noteId).catch(() => []);
      setOrphans(local.filter((r) => Date.now() - r.heartbeat > ORPHAN_MS));
    }
  }, [noteId]);

  const session = useMemo(() => new RecordingSession(noteId, () => refresh()), [noteId, refresh]);
  useEffect(() => {
    refresh();
  }, [refresh]);
  useEffect(() => () => session.dispose(), [session]);

  // Warn before leaving while audio isn't on the server yet (PRD 12.6).
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (session.unsaved) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const online = () => session.upload();
    window.addEventListener("beforeunload", warn);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("online", online);
    };
  }, [session]);

  // The toolbar's voice button opens the recorder here.
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const start = () => {
      setOpen(true);
      box.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    window.addEventListener("scriptr:record", start);
    return () => window.removeEventListener("scriptr:record", start);
  }, []);

  const count = recordings?.length ?? 0;

  return (
    <section ref={box} aria-labelledby="audio-h" className="rounded-xl bg-sunken p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="audio-h" className="flex min-w-0 flex-1 items-center gap-2 font-semibold text-xl">
          <Mic className="size-4 shrink-0 text-accent" aria-hidden /> Recordings
          {count ? <span className="text-sm font-normal text-muted">({count})</span> : null}
        </h2>
        {!open && (
          <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
            <Mic className="size-3.5" aria-hidden /> Record
          </Button>
        )}
      </div>

      {orphans.map((o) => (
        <Recovery key={o.id} rec={o} onDone={refresh} />
      ))}

      {open && <RecorderPanel session={session} onClose={() => setOpen(false)} />}

      {recordings === null ? (
        <div className="mt-3 h-3 w-1/2 animate-pulse rounded bg-surface-2" aria-hidden />
      ) : recordings.length ? (
        <ul className="mt-3 space-y-3">
          {recordings.map((r, i) => (
            <RecordingItem key={r.id} rec={r} n={i + 1} noteId={noteId} onChanged={refresh} onInsert={onInsert} onScriptures={onScriptures} />
          ))}
        </ul>
      ) : (
        !open && (
          <p className="mt-2 text-sm text-muted">
            Record a sermon or study session and keep it with this note. You can transcribe it later; your notes are never replaced.
          </p>
        )
      )}
    </section>
  );
}

/* ---------- recorder ---------- */

function RecorderPanel({ session, onClose }: { session: RecordingSession; onClose: () => void }) {
  const v = useSyncExternalStore(
    (f) => session.subscribe(f),
    () => session.view,
    () => session.view,
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const unsupported = useMemo(() => recordingSupport(), []);
  const live = v.state === "recording" || v.state === "paused";

  return (
    <div className="mt-3 rounded-lg border border-line bg-surface-2/60 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2" aria-live="polite">
          <span
            aria-hidden
            className={cx(
              "size-2.5 rounded-full",
              v.state === "recording" ? "animate-pulse bg-danger" : v.state === "paused" ? "bg-accent" : "bg-line-strong",
            )}
          />
          <span className="font-mono text-lg tabular-nums" aria-label="Recording time">
            {formatDuration(v.elapsedMs)}
          </span>
          <span className="text-xs text-muted">
            {v.state === "recording" ? "Recording" : v.state === "paused" ? "Paused" : v.state === "requesting" ? "Waiting for microphone…" : v.state === "saving" ? "Saving…" : v.state === "done" ? "Saved" : ""}
          </span>
        </div>
        {/* Input level: shows the microphone is picking up sound */}
        <div className="flex h-6 flex-1 items-end gap-0.5" aria-hidden>
          {Array.from({ length: 16 }, (_, i) => (
            <span
              key={i}
              className={cx("w-1 rounded-sm transition-[height] duration-100", v.state === "recording" ? "bg-accent" : "bg-line")}
              style={{ height: `${Math.max(12, Math.min(100, v.level * 100 * (0.6 + 0.4 * Math.sin(i * 1.7 + v.elapsedMs / 180) ** 2)))}%` }}
            />
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {(v.state === "idle" || v.state === "error" || v.state === "done") && (
          <Button variant="primary" onClick={() => session.start()} disabled={!!unsupported}>
            <Mic className="size-4" aria-hidden /> {v.state === "done" ? "Record another" : "Start recording"}
          </Button>
        )}
        {v.state === "recording" && (
          <Button onClick={() => session.pause()}>
            <Pause className="size-4" aria-hidden /> Pause
          </Button>
        )}
        {v.state === "paused" && (
          <Button onClick={() => session.resume()}>
            <Play className="size-4" aria-hidden /> Resume
          </Button>
        )}
        {live && (
          <Button variant="primary" onClick={() => session.stop()}>
            <Square className="size-3.5" aria-hidden /> Stop &amp; save
          </Button>
        )}
        {live && (
          <Button variant="ghost" onClick={() => setConfirmCancel(true)}>
            <X className="size-4" aria-hidden /> Cancel
          </Button>
        )}
        {(v.state === "idle" || v.state === "error" || v.state === "done") && (
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        )}
      </div>

      <div className="mt-2 space-y-1.5 text-sm" aria-live="polite">
        {unsupported && <p className="text-danger">{unsupported}</p>}
        {v.error && (
          <p className="flex items-start gap-1.5 text-danger">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {v.error}
          </p>
        )}
        {v.notice && <p className="text-ink-2">{v.notice}</p>}
        {v.state === "saving" && !v.uploadError && (
          <p className="flex items-center gap-1.5 text-muted">
            <Loader2 className="size-3.5 animate-spin" aria-hidden /> Uploading…
          </p>
        )}
        {v.uploadError && (
          <p className="flex items-start gap-1.5 text-danger">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {v.uploadError}
            <button type="button" className="underline" onClick={() => session.upload()}>
              Retry now
            </button>
          </p>
        )}
        {live && <p className="text-xs text-muted">Keep this page open while recording. Audio is saved on this device as you go.</p>}
        {v.state === "idle" && !unsupported && <p className="text-xs text-muted">Your browser will ask to use the microphone.</p>}
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this recording?"
        body="What you've recorded so far will be deleted. Your note isn't affected."
        confirmLabel="Delete recording"
        onCancel={() => setConfirmCancel(false)}
        onConfirm={async () => {
          setConfirmCancel(false);
          await session.cancel();
        }}
      />
    </div>
  );
}

/** A recording left on this device (tab closed, crash or lost connection). */
function Recovery({ rec, onDone }: { rec: LocalRecording; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const when = new Date(rec.startedAt).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <div role="alert" className="mt-3 rounded-lg border border-accent/40 bg-accent-soft p-3 text-sm">
      <p className="text-ink">
        A recording from {when} wasn&apos;t fully saved to your account. It&apos;s still on this device.
      </p>
      {err && <p className="mt-1 text-danger">{err}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            const fresh = await localStore.get(rec.id);
            if (fresh && !fresh.stopped) await localStore.put({ ...fresh, stopped: true });
            const ok = await uploadPending(rec.id, setErr);
            setBusy(false);
            if (ok) onDone();
          }}
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Upload className="size-3.5" aria-hidden />} Save it now
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm(true)}>
          Discard
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        title="Discard this recording?"
        body="It will be deleted from this device and can't be recovered. Your note isn't affected."
        confirmLabel="Discard"
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setConfirm(false);
          await discardLocal(rec);
          onDone();
        }}
      />
    </div>
  );
}

/* ---------- a saved recording ---------- */

function RecordingItem({
  rec, n, noteId, onChanged, onInsert, onScriptures,
}: {
  rec: Recording;
  n: number;
  noteId: string;
  onChanged: () => void;
  onInsert: (text: string) => void;
  onScriptures: (rows: NoteScriptureRow[]) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const when = new Date(rec.started_at).toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  const size = rec.segments.reduce((s, x) => s + x.size_bytes, 0);

  return (
    <li className="rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 className="font-medium">Recording {n}</h3>
        <span className="text-xs text-muted">
          {when} · {formatDuration(rec.duration_ms)} · {(size / 1024 / 1024).toFixed(1)} MB
        </span>
        {rec.status !== "ready" && <span className="text-xs text-danger">Upload incomplete</span>}
        <button
          type="button"
          onClick={() => setConfirm(true)}
          aria-label={`Delete recording ${n}`}
          className="ml-auto grid size-8 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-danger"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>
      {rec.segments.length ? <Player rec={rec} /> : <p className="mt-2 text-sm text-muted">No audio was uploaded for this recording.</p>}
      {rec.status === "ready" && (
        <TranscriptPanel rec={rec} noteId={noteId} onChanged={onChanged} onInsert={onInsert} onScriptures={onScriptures} />
      )}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
      <ConfirmDialog
        open={confirm}
        title={`Delete recording ${n}?`}
        body="The audio and its transcript will be permanently deleted. Your note, including anything you inserted from the transcript, isn't affected."
        confirmLabel="Delete recording"
        busy={deleting}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setDeleting(true);
          const r = await deleteRecording(rec.id);
          setDeleting(false);
          setConfirm(false);
          if (!r.ok) setErr(r.error);
          else onChanged();
        }}
      />
    </li>
  );
}

/** Plays a recording's segments back to back as one track, with seeking and speed (PRD 12.3). */
function Player({ rec }: { rec: Recording }) {
  const { prefs, setPrefs } = usePrefs();
  const rate = prefs.audio_preferences?.playbackRate ?? 1;
  const audio = useRef<HTMLAudioElement>(null);
  const [urls, setUrls] = useState<string[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [seg, setSeg] = useState(0);
  const [pos, setPos] = useState(0); // ms into the whole recording
  const [playing, setPlaying] = useState(false);
  const pending = useRef<{ seg: number; offset: number; play: boolean } | null>(null);
  const offsets = useMemo(() => {
    const o: number[] = [];
    rec.segments.reduce((acc, s) => (o.push(acc), acc + s.duration_ms), 0);
    return o;
  }, [rec.segments]);
  const total = rec.duration_ms || rec.segments.reduce((s, x) => s + x.duration_ms, 0);

  const load = async () => {
    if (urls) return urls;
    const r = await playbackUrls(rec.id);
    if (!r.ok) {
      setErr(r.error);
      return null;
    }
    setUrls(r.urls);
    return r.urls;
  };

  const go = async (target: number, play: boolean) => {
    const u = await load();
    if (!u) return;
    let i = offsets.findLastIndex((o) => o <= target);
    if (i < 0) i = 0;
    pending.current = { seg: i, offset: (target - offsets[i]) / 1000, play };
    if (i !== seg || !audio.current?.src) setSeg(i);
    else apply();
  };

  const apply = () => {
    const a = audio.current;
    const p = pending.current;
    if (!a || !p) return;
    pending.current = null;
    try {
      a.currentTime = p.offset;
    } catch {
      /* not seekable yet */
    }
    a.playbackRate = rate;
    if (p.play) a.play().catch(() => setPlaying(false));
  };

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = rate;
  }, [rate]);

  const toggle = () => {
    const a = audio.current;
    if (playing && a) return a.pause();
    go(pos >= total - 250 ? 0 : pos, true);
  };

  return (
    <div className="mt-2">
      {urls && (
        // No captions track: the transcript below is the text alternative.
        <audio
          ref={audio}
          src={urls[seg]}
          preload="auto"
          onLoadedMetadata={apply}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setPos(offsets[seg] + e.currentTarget.currentTime * 1000)}
          onEnded={() => {
            if (seg + 1 < urls.length) {
              pending.current = { seg: seg + 1, offset: 0, play: true };
              setSeg(seg + 1);
            } else {
              setPlaying(false);
              setPos(total);
            }
          }}
          onError={() => setErr("This audio couldn't be played in this browser.")}
          className="hidden"
        />
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause playback" : "Play recording"}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-ink hover:opacity-90"
        >
          {playing ? <Pause className="size-4" aria-hidden /> : <Play className="ml-0.5 size-4" aria-hidden />}
        </button>
        <span className="w-12 text-right font-mono text-xs tabular-nums text-muted">{formatDuration(pos)}</span>
        <input
          type="range"
          min={0}
          max={Math.max(1, total)}
          step={1000}
          value={Math.min(pos, total)}
          onChange={(e) => {
            const t = Number(e.target.value);
            setPos(t);
            go(t, playing);
          }}
          aria-label="Playback position"
          className="h-1.5 min-w-0 flex-1 accent-[var(--accent)]"
        />
        <span className="w-12 font-mono text-xs tabular-nums text-muted">{formatDuration(total)}</span>
        <label className="sr-only" htmlFor={`rate-${rec.id}`}>
          Playback speed
        </label>
        <select
          id={`rate-${rec.id}`}
          value={rate}
          onChange={(e) => {
            const r = Number(e.target.value);
            setPrefs({ audio_preferences: { ...prefs.audio_preferences, playbackRate: r } });
            updatePreferences({ audio_preferences: { ...prefs.audio_preferences, playbackRate: r } });
          }}
          className="h-8 rounded-md border border-line bg-surface px-1.5 text-xs"
        >
          {PLAYBACK_RATES.map((r) => (
            <option key={r} value={r}>
              {r}×
            </option>
          ))}
        </select>
      </div>
      {err && <p className="mt-1 text-sm text-danger">{err}</p>}
    </div>
  );
}

/* ---------- transcript ---------- */

function TranscriptPanel({
  rec, noteId, onChanged, onInsert, onScriptures,
}: {
  rec: Recording;
  noteId: string;
  onChanged: () => void;
  onInsert: (text: string) => void;
  onScriptures: (rows: NoteScriptureRow[]) => void;
}) {
  const [t, setT] = useState<Transcript | null>(rec.transcript);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState(rec.transcript?.content ?? "");
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">("idle");
  const [flash, setFlash] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [refs, setRefs] = useState<{ key: string; label: string }[] | null>(null);
  const [adding, setAdding] = useState(false);
  const poll = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = t?.status === "queued" || t?.status === "processing";

  const fetchState = useCallback(async () => {
    const res = await fetch(`/api/audio/transcribe?recordingId=${rec.id}`, { cache: "no-store" }).catch(() => null);
    const body = res?.ok ? ((await res.json()) as { transcript: Transcript | null }) : null;
    if (body) {
      setT(body.transcript);
      if (body.transcript?.status === "ready") setText(body.transcript.content);
    }
    const still = !body || body.transcript?.status === "queued" || body.transcript?.status === "processing";
    if (still) poll.current = setTimeout(fetchState, 2500);
  }, [rec.id]);

  useEffect(() => {
    if (running) poll.current = setTimeout(fetchState, 2500);
    return () => {
      if (poll.current) clearTimeout(poll.current);
    };
  }, [running, fetchState]);

  const start = async () => {
    setErr(null);
    const res = await fetch("/api/audio/transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordingId: rec.id }),
    }).catch(() => null);
    if (!res) return setErr("You're offline. Try again when you're connected.");
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return setErr(body.error ?? "Couldn't start transcription.");
    setT(body.transcript);
  };

  const save = async () => {
    if (!t || text === t.content) return;
    setSaved("saving");
    const r = await saveTranscript(t.id, text);
    if (!r.ok) {
      setSaved("idle");
      return setErr(r.error);
    }
    setT({ ...t, content: text, edited: true });
    setSaved("saved");
  };

  const show = (msg: string) => {
    setFlash(msg);
    setTimeout(() => setFlash(null), 2500);
  };

  if (!t)
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={start}>
          <FileText className="size-3.5" aria-hidden /> Transcribe
        </Button>
        <span className="text-xs text-muted">Turns the audio into text you can edit. Your notes stay as they are.</span>
        {err && <p className="w-full text-sm text-danger">{err}</p>}
      </div>
    );

  if (running)
    return (
      <p className="mt-3 flex items-center gap-1.5 text-sm text-muted" aria-live="polite">
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
        {t.status === "queued" ? "Queued for transcription…" : `Transcribing… ${t.segments_total > 1 ? `part ${Math.min(t.segments_done + 1, t.segments_total)} of ${t.segments_total}` : ""}`}
        <span className="text-xs">You can keep working.</span>
      </p>
    );

  if (t.status === "failed")
    return (
      <div className="mt-3 text-sm" role="alert">
        <p className="flex items-start gap-1.5 text-danger">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t.error ?? "Transcription failed."}
          {t.segments_done > 0 && t.segments_total > 1 ? ` (${t.segments_done} of ${t.segments_total} parts done.)` : ""}
        </p>
        <Button size="sm" className="mt-2" onClick={start}>
          <RotateCcw className="size-3.5" aria-hidden /> Try again
        </Button>
        {err && <p className="mt-1 text-danger">{err}</p>}
      </div>
    );

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">Transcript</h4>
        {t.edited && <span className="text-xs text-muted">· edited</span>}
        <span className="text-xs text-muted" aria-live="polite">
          {saved === "saving" ? "· saving…" : saved === "saved" ? "· saved" : ""}
        </span>
      </div>
      <label htmlFor={`tr-${rec.id}`} className="sr-only">
        Transcript text
      </label>
      <textarea
        id={`tr-${rec.id}`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setSaved("idle");
        }}
        onBlur={save}
        rows={Math.min(14, Math.max(4, Math.ceil(text.length / 90)))}
        className="mt-1 w-full resize-y rounded-md border border-line bg-surface p-2.5 text-[0.95rem] leading-relaxed"
      />
      <p className="text-xs text-muted">Machine transcription can mishear names and verses. Edit it freely; it&apos;s saved when you click away.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              show("Copied");
            } catch {
              setErr("Couldn't copy. Select the text and copy it instead.");
            }
          }}
        >
          <Copy className="size-3.5" aria-hidden /> Copy
        </Button>
        <Button
          size="sm"
          onClick={async () => {
            await save();
            onInsert(text);
            show("Added to the end of your note");
          }}
        >
          <FileText className="size-3.5" aria-hidden /> Add to note
        </Button>
        <Button
          size="sm"
          onClick={() => {
            const found = uniqueRefs(findScriptureRefs(normalizeSpokenRefs(text))).map((r) => ({ key: r.key, label: formatRef(r.ref) }));
            setRefs(found);
          }}
        >
          <BookOpen className="size-3.5" aria-hidden /> Find scriptures
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>
          <Trash2 className="size-3.5" aria-hidden /> Delete transcript
        </Button>
        {flash && (
          <span className="inline-flex items-center gap-1 text-xs text-ink-2" aria-live="polite">
            <Check className="size-3.5" aria-hidden /> {flash}
          </span>
        )}
      </div>

      {refs && (
        <div className="mt-3 rounded-md border border-line bg-surface-2/60 p-3 text-sm">
          {refs.length ? (
            <>
              <p className="text-ink-2">Scriptures mentioned in the transcript:</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {refs.map((r) => (
                  <li key={r.key} className="rounded bg-scripture-bg px-1.5 py-0.5 text-scripture">
                    {r.label}
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={adding}
                  onClick={async () => {
                    setAdding(true);
                    let rows: NoteScriptureRow[] | null = null;
                    for (const r of refs) {
                      const res = await addNoteScripture(noteId, r.key);
                      if ("scriptures" in res && res.scriptures) rows = res.scriptures;
                    }
                    setAdding(false);
                    if (rows) onScriptures(rows);
                    setRefs(null);
                    show(`Added ${refs.length} to this note's scriptures`);
                  }}
                >
                  {adding ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null} Add to note&apos;s scriptures
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setRefs(null)}>
                  Close
                </Button>
              </div>
            </>
          ) : (
            <p className="text-muted">
              No scripture references were found. If a verse was misheard, correct it in the transcript and try again.{" "}
              <button type="button" className="underline" onClick={() => setRefs(null)}>
                Close
              </button>
            </p>
          )}
        </div>
      )}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}

      <ConfirmDialog
        open={confirm}
        title="Delete this transcript?"
        body="The transcript text will be deleted. The recording stays, so you can transcribe it again. Anything you added to your note stays too."
        confirmLabel="Delete transcript"
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setConfirm(false);
          const r = await deleteTranscript(t.id);
          if (!r.ok) return setErr(r.error);
          setT(null);
          setText("");
          onChanged();
        }}
      />
    </div>
  );
}
