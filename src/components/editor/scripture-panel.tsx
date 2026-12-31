"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BookMarked, Pencil, Plus, RotateCcw, X } from "lucide-react";
import { addNoteScripture, correctNoteScripture, removeNoteScripture, restoreNoteScripture } from "@/app/actions/notes";
import { BOOK_ORDER } from "@/lib/scripture/books";
import { formatRef, parseRefKey } from "@/lib/scripture/parse";
import type { NoteScripture } from "@/lib/types";
import { cx, inputClass } from "@/components/ui";

type Item = { key: string; row?: NoteScripture; unsaved?: boolean };

/** Scriptures linked to this note, with correction controls (PRD 8.7). */
export function ScripturePanel({
  noteId,
  rows,
  liveKeys,
  activeKey,
  onRows,
  onOpen,
}: {
  noteId: string;
  rows: NoteScripture[];
  liveKeys: string[];
  /** The passage shown in the docked panel, highlighted in the list. */
  activeKey?: string;
  onRows: (r: NoteScripture[]) => void;
  onOpen: (key: string, anchor: DOMRect | null) => void;
}) {
  const [adding, setAdding] = useState("");
  const addInput = useRef<HTMLInputElement>(null);
  // ⌘K from the editor or the toolbar's scripture button.
  useEffect(() => {
    const focus = () => {
      addInput.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      addInput.current?.focus();
    };
    window.addEventListener("scriptr:add-scripture", focus);
    return () => window.removeEventListener("scriptr:add-scripture", focus);
  }, []);
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const byKey = new Map(rows.map((r) => [r.ref_key, r]));
  const items: Item[] = [
    ...rows.filter((r) => r.source_type !== "removed").map((r) => ({ key: r.ref_key, row: r })),
    ...liveKeys.filter((k) => !byKey.has(k)).map((k) => ({ key: k, unsaved: true })),
  ].sort((a, b) => order(a.key) - order(b.key));
  const removed = rows.filter((r) => r.source_type === "removed");

  const run = (fn: () => Promise<{ scriptures?: NoteScripture[]; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
      if (res.scriptures) onRows(res.scriptures);
    });

  return (
    <aside aria-labelledby="scriptures-heading">
      <h2 id="scriptures-heading" className="flex items-center gap-2 text-sm font-medium text-ink-2">
        <BookMarked className="size-4" aria-hidden /> Scriptures
        <span className="ml-auto text-xs font-normal text-muted">{items.length}</span>
      </h2>

      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted">References you type, like Psalm 23 or 1 John 4:8, will appear here.</p>
      ) : (
        <ul className="mt-3 space-y-1">
          {items.map((it) => (
            <li key={it.key} className="group">
              {editing === it.key && it.row ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const row = it.row!;
                    setEditing(null);
                    run(() => correctNoteScripture(noteId, row.id, editValue));
                  }}
                  className="flex gap-1"
                >
                  <label htmlFor={`edit-${it.key}`} className="sr-only">Correct reference</label>
                  <input id={`edit-${it.key}`} autoFocus value={editValue} onChange={(e) => setEditValue(e.target.value)} className={cx(inputClass, "h-8")} />
                  <button type="button" onClick={() => setEditing(null)} className="px-2 text-xs text-muted">Cancel</button>
                </form>
              ) : (
                <div className={cx("flex items-center gap-1 rounded-xl hover:bg-sunken", activeKey === it.key && "bg-accent-soft")}>
                  <button
                    type="button"
                    aria-current={activeKey === it.key ? "true" : undefined}
                    onClick={(e) => onOpen(it.key, e.currentTarget.getBoundingClientRect())}
                    className="min-w-0 flex-1 truncate px-2 py-1.5 text-left text-sm text-scripture"
                  >
                    {label(it.key)}
                    {it.row?.source_type === "manual" ? <span className="ml-1.5 text-[10px] text-muted uppercase">added</span> : null}
                    {it.unsaved ? <span className="ml-1.5 text-[10px] text-muted">saving…</span> : null}
                  </button>
                  {it.row ? (
                    <span className="flex opacity-100 transition-opacity lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                      <button
                        type="button"
                        aria-label={`Correct ${label(it.key)}`}
                        onClick={() => {
                          setEditing(it.key);
                          setEditValue(label(it.key));
                        }}
                        className="grid size-7 place-items-center rounded text-muted hover:text-ink"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${label(it.key)}`}
                        onClick={() => run(() => removeNoteScripture(noteId, it.row!.id))}
                        className="grid size-7 place-items-center rounded text-muted hover:text-danger"
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  ) : null}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <form
        className="mt-3 flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!adding.trim()) return;
          const v = adding;
          setAdding("");
          run(() => addNoteScripture(noteId, v));
        }}
      >
        <label htmlFor="add-scripture" className="sr-only">Add a scripture without putting it in the text</label>
        <input id="add-scripture" ref={addInput} value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="Add a scripture…" className={cx(inputClass, "h-10 rounded-xl text-sm")} />
        <button type="submit" disabled={pending} aria-label="Add scripture" className="grid size-10 shrink-0 place-items-center rounded-xl bg-sunken hover:bg-sunken-hover">
          <Plus className="size-4" />
        </button>
      </form>
      {error ? <p className="mt-2 text-xs text-danger" role="alert">{error}</p> : null}

      {removed.length ? (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-xs text-muted">Not linked ({removed.length})</summary>
          <ul className="mt-2 space-y-1">
            {removed.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 px-2 text-muted">
                <span className="truncate line-through">{label(r.ref_key)}</span>
                <button type="button" onClick={() => run(() => restoreNoteScripture(noteId, r.id))} className="inline-flex items-center gap-1 text-xs hover:text-ink">
                  <RotateCcw className="size-3" /> Restore
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </aside>
  );
}

function label(key: string) {
  const r = parseRefKey(key);
  return r ? formatRef(r) : key;
}
function order(key: string) {
  const r = parseRefKey(key);
  return r ? (BOOK_ORDER[r.book] ?? 99) * 1e6 + r.chapter * 1000 + (r.verse ?? 0) : 1e9;
}
