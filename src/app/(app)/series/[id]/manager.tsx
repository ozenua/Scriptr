"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from "lucide-react";
import { addNotesToSeries, deleteSeries, removeNoteFromSeries, reorderSeries } from "@/app/actions/series";
import { ConfirmDialog } from "@/components/confirm";
import { Drawer } from "@/components/drawer";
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
  const [showAdd, setShowAdd] = useState(false);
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
        <h2 id="sermons-h" className={cx("mr-auto text-xl font-semibold", !sermons.length && "sr-only")}>Sermons</h2>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}><Pencil className="size-3.5" /> Edit series</Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirmDel(true)} className="text-danger"><Trash2 className="size-3.5" /> Delete</Button>
        {sermons.length ? <div className="w-36"><NewNoteButton seriesId={series.id} /></div> : null}
      </div>

      {sermons.length ? (
        <ol className="divide-y divide-hairline rounded-[24px] bg-surface py-1">
          {sermons.map((s, i) => (
            <li key={s.id} className="flex items-center gap-3 py-2.5 pr-2 pl-4">
              <span className="w-5 text-right font-semibold text-ink-faint tabular-nums">{i + 1}</span>
              <Link href={`/notes/${s.id}`} className="min-w-0 flex-1">
                <span className="block truncate text-base font-medium hover:text-accent">{noteTitle(s)}</span>
                <span className="block truncate text-[13px] text-ink-faint">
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
        <div className="flex flex-col items-center px-6 pt-6 pb-2 text-center">
          <div className="relative h-32 w-44" aria-hidden>
            <span className="absolute top-3 left-1 h-28 w-28 -rotate-6 rounded-2xl bg-gradient-to-b from-surface to-transparent shadow-[0_1px_0_var(--hairline)]" />
            <span className="absolute top-0 right-1 h-28 w-28 rotate-3 rounded-2xl bg-gradient-to-b from-surface to-transparent shadow-[0_1px_0_var(--hairline)]" />
          </div>
          <p className="mt-6 text-lg font-semibold">Nothing in this series yet</p>
          <p className="mt-2 max-w-72 text-[15px] text-ink-secondary">Pull in sermons you have already written, or start the first one now.</p>
          <div className="mt-6 w-full max-w-sm space-y-2.5">
            {available.length ? (
              <button type="button" onClick={() => setShowAdd(true)} className="h-12 w-full rounded-2xl bg-inverse px-4 text-[15px] font-medium text-on-inverse hover:bg-inverse/90">
                Add existing sermons
              </button>
            ) : null}
            <NewNoteButton seriesId={series.id} look={available.length ? "soft" : "default"} label="Start a sermon note" />
          </div>
        </div>
      )}

      {available.length && (sermons.length || showAdd) ? (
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

      <Drawer open={editing} onClose={() => setEditing(false)} title="Edit series">
        <SeriesForm series={series} existingTitles={existingTitles} onDone={() => { setEditing(false); router.refresh(); }} />
      </Drawer>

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
