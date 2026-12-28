"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from "lucide-react";
import { addNotesToSeries, deleteSeries, removeNoteFromSeries, reorderSeries } from "@/app/actions/series";
import { ConfirmDialog } from "@/components/confirm";
import { NewNoteButton } from "@/components/shell/new-note";
import { SeriesForm } from "@/components/series/series-form";
import { Button, cx, inputClass } from "@/components/ui";
import type { NoteCardData } from "@/lib/queries";
import { formatDate } from "@/lib/format";
import { noteTitle, type Series } from "@/lib/types";

export function SeriesManager({
  series,
  sermons: initial,
  available,
  existingTitles,
}: {
  series: Series;
  sermons: NoteCardData[];
  available: { id: string; title: string; note_date: string }[];
  existingTitles: string[];
}) {
  const router = useRouter();
  const [sermons, setSermons] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [adding, setAdding] = useState("");
  const [pending, start] = useTransition();

  function move(i: number, d: -1 | 1) {
    const next = [...sermons];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setSermons(next);
    start(() => reorderSeries(series.id, next.map((s) => s.id)));
  }

  return (
    <section aria-labelledby="sermons-h">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 id="sermons-h" className="mr-auto font-serif text-xl">Sermons</h2>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}><Pencil className="size-3.5" /> Edit series</Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirmDel(true)} className="text-danger"><Trash2 className="size-3.5" /> Delete</Button>
        <div className="w-36"><NewNoteButton seriesId={series.id} /></div>
      </div>

      {sermons.length ? (
        <ol className="divide-y divide-line rounded-xl border border-line bg-surface">
          {sermons.map((s, i) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-6 text-right font-serif text-muted tabular-nums">{i + 1}</span>
              <Link href={`/notes/${s.id}`} className="min-w-0 flex-1">
                <span className="block truncate font-medium hover:text-accent">{noteTitle(s)}</span>
                <span className="block truncate text-xs text-muted">
                  {formatDate(s.note_date)}{s.minister_name ? ` · ${s.minister_name}` : ""}{s.scriptureCount ? ` · ${s.scriptureCount} scriptures` : ""}
                </span>
              </Link>
              <div className="flex">
                <IconBtn label="Move up" disabled={i === 0 || pending} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></IconBtn>
                <IconBtn label="Move down" disabled={i === sermons.length - 1 || pending} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></IconBtn>
                <IconBtn
                  label={`Remove ${noteTitle(s)} from series`}
                  onClick={() => {
                    setSermons((x) => x.filter((n) => n.id !== s.id));
                    start(async () => { await removeNoteFromSeries(series.id, s.id); router.refresh(); });
                  }}
                >
                  <X className="size-4" />
                </IconBtn>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed border-line-strong p-6 text-center text-sm text-muted">No sermons yet. Add one below or start a new sermon note.</p>
      )}

      {available.length ? (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!adding) return;
            start(async () => {
              await addNotesToSeries(series.id, [adding]);
              setAdding("");
              router.refresh();
            });
          }}
        >
          <label htmlFor="add-existing" className="sr-only">Add an existing sermon</label>
          <select id="add-existing" value={adding} onChange={(e) => setAdding(e.target.value)} className={cx(inputClass, "h-9 max-w-md")}>
            <option value="">Add an existing sermon…</option>
            {available.map((n) => (
              <option key={n.id} value={n.id}>{noteTitle({ title: n.title, note_type: "sermon" })} ({formatDate(n.note_date)})</option>
            ))}
          </select>
          <Button size="sm" type="submit" disabled={!adding || pending} className="h-9"><Plus className="size-4" /> Add</Button>
        </form>
      ) : null}

      {editing ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setEditing(false)}>
          <div role="dialog" aria-label="Edit series" className="w-full max-w-md rounded-xl border border-line bg-surface p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-4 font-serif text-xl">Edit series</h2>
            <SeriesForm series={series} existingTitles={existingTitles} onDone={() => { setEditing(false); router.refresh(); }} />
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmDel}
        title={`Delete “${series.title}”?`}
        body="The series is removed, but its sermons are kept. They'll simply no longer belong to a series."
        confirmLabel="Delete series"
        busy={pending}
        onCancel={() => setConfirmDel(false)}
        onConfirm={() => start(() => deleteSeries(series.id))}
      />
    </section>
  );
}

function IconBtn({ label, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} className="grid size-8 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-30" {...p}>
      {children}
    </button>
  );
}
