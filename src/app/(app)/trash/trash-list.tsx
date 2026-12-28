"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteNoteForever, emptyTrash, restoreNote } from "@/app/actions/notes";
import { ConfirmDialog } from "@/components/confirm";
import { Button } from "@/components/ui";
import { noteTitle, NOTE_TYPE_LABEL, type NoteType } from "@/lib/types";

type Row = { id: string; title: string; note_type: NoteType; deleted_at: string };

export function TrashList({ notes }: { notes: Row[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState<Row | "all" | null>(null);
  const daysLeft = (d: string) => Math.max(0, 30 - Math.floor((Date.now() - new Date(d).getTime()) / 864e5));
  const act = (fn: () => Promise<void>) => start(async () => { await fn(); setConfirm(null); router.refresh(); });

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => setConfirm("all")}>Empty trash</Button>
      </div>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {notes.map((n) => (
          <li key={n.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{noteTitle(n)}</p>
              <p className="text-xs text-muted">{NOTE_TYPE_LABEL[n.note_type]} · deleted permanently in {daysLeft(n.deleted_at)} days</p>
            </div>
            <Button size="sm" disabled={pending} onClick={() => act(() => restoreNote(n.id))}>Restore</Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirm(n)} className="text-danger">Delete forever</Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!confirm}
        title={confirm === "all" ? "Empty the trash?" : "Delete this note forever?"}
        body={
          confirm === "all"
            ? `${notes.length} note${notes.length === 1 ? "" : "s"} will be permanently deleted. This can't be undone.`
            : "This note will be permanently deleted. This can't be undone."
        }
        confirmLabel="Delete permanently"
        busy={pending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => act(() => (confirm === "all" ? emptyTrash() : deleteNoteForever((confirm as Row).id)))}
      />
    </>
  );
}
