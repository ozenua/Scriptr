"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Note, NoteScripture, TiptapDoc } from "@/lib/types";

export type SaveState = "saved" | "pending" | "saving" | "offline" | "error" | "conflict";

export type MetaFields = Partial<
  Pick<Note, "title" | "minister_name" | "location" | "study_topic" | "note_date" | "primary_scripture">
>;

interface Draft {
  fields: MetaFields;
  content?: TiptapDoc;
  baseRevision: number;
  at: number;
}

const DEBOUNCE_MS = 1200;
const key = (id: string) => `scriptr:draft:${id}`;

export function readDraft(id: string): Draft | null {
  try {
    const raw = localStorage.getItem(key(id));
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}
function writeDraft(id: string, d: Draft) {
  try {
    localStorage.setItem(key(id), JSON.stringify(d));
  } catch {
    /* storage full or blocked: the in-memory copy still retries */
  }
}
function clearDraft(id: string) {
  try {
    localStorage.removeItem(key(id));
  } catch {}
}

/**
 * Autosave (PRD 7.5): debounce, keep a local draft until the server confirms,
 * retry when the connection returns, and surface conflicts instead of
 * overwriting (PRD 17.4). Nothing is dropped silently.
 */
export function useAutosave(noteId: string, initialRevision: number, onScriptures: (s: NoteScripture[]) => void) {
  const [state, setState] = useState<SaveState>("saved");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [conflict, setConflict] = useState<Note | null>(null);
  const revision = useRef(initialRevision);
  const fields = useRef<MetaFields>({});
  const content = useRef<TiptapDoc | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef(false);
  const again = useRef(false);
  const conflicted = useRef(false);
  const onScripturesRef = useRef(onScriptures);
  onScripturesRef.current = onScriptures;

  const dirty = () => Object.keys(fields.current).length > 0 || content.current !== undefined;

  const persist = useCallback(() => {
    if (!dirty()) return;
    writeDraft(noteId, { fields: fields.current, content: content.current, baseRevision: revision.current, at: Date.now() });
  }, [noteId]);

  const flush = useCallback(
    async (opts: { force?: boolean; keepalive?: boolean } = {}) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      if (!dirty()) return;
      if (conflicted.current && !opts.force) return;
      if (inflight.current) {
        again.current = true;
        return;
      }
      inflight.current = true;
      const sentFields = fields.current;
      const sentContent = content.current;
      fields.current = {};
      content.current = undefined;
      setState("saving");

      const restore = () => {
        fields.current = { ...sentFields, ...fields.current };
        if (content.current === undefined) content.current = sentContent;
        persist();
      };

      try {
        const res = await fetch(`/api/notes/${noteId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          keepalive: opts.keepalive,
          body: JSON.stringify({
            ...sentFields,
            ...(sentContent !== undefined ? { content: sentContent } : {}),
            baseRevision: revision.current,
            force: opts.force || undefined,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.status === 409) {
          restore();
          conflicted.current = true;
          setConflict(json.note ?? null);
          setState("conflict");
        } else if (!res.ok) {
          restore();
          setState("error");
          retry.current = setTimeout(() => void flush(), 8000);
        } else {
          revision.current = json.revision;
          conflicted.current = false;
          setConflict(null);
          if (json.scriptures) onScripturesRef.current(json.scriptures);
          setSavedAt(new Date());
          if (dirty()) {
            persist();
            setState("pending");
          } else {
            clearDraft(noteId);
            setState("saved");
          }
        }
      } catch {
        restore();
        setState("offline");
      } finally {
        inflight.current = false;
        if (again.current) {
          again.current = false;
          void flush();
        }
      }
    },
    [noteId, persist],
  );

  const schedule = useCallback(() => {
    persist();
    if (!conflicted.current) setState((s) => (s === "offline" ? s : "pending"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
  }, [flush, persist]);

  const setField = useCallback(
    <K extends keyof MetaFields>(k: K, v: MetaFields[K]) => {
      fields.current = { ...fields.current, [k]: v };
      schedule();
    },
    [schedule],
  );

  const setContent = useCallback(
    (doc: TiptapDoc) => {
      content.current = doc;
      schedule();
    },
    [schedule],
  );

  /** Adopt the server copy and drop local changes (conflict: "use theirs"). */
  const adopt = useCallback(
    (n: Note) => {
      fields.current = {};
      content.current = undefined;
      revision.current = n.revision;
      conflicted.current = false;
      clearDraft(noteId);
      setConflict(null);
      setState("saved");
    },
    [noteId],
  );

  /** Restore an unsynced local draft from a previous visit. */
  const restoreDraft = useCallback(
    (d: Draft, serverNote: Note) => {
      fields.current = d.fields;
      content.current = d.content;
      if (d.baseRevision !== serverNote.revision) {
        conflicted.current = true;
        setConflict(serverNote);
        setState("conflict");
        persist();
      } else {
        schedule();
      }
    },
    [persist, schedule],
  );

  useEffect(() => {
    const online = () => {
      if (dirty()) void flush();
    };
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty() || inflight.current) {
        persist();
        e.preventDefault();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void flush();
      }
    };
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("keydown", onKey);
      if (retry.current) clearTimeout(retry.current);
      // Leaving the page via in-app navigation: send what's pending.
      if (dirty() && !conflicted.current) {
        persist();
        void flush({ keepalive: true });
      }
    };
  }, [flush, persist]);

  return { state, savedAt, conflict, setField, setContent, flush, adopt, restoreDraft, revision };
}
