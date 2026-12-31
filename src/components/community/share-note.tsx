"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Check, Users } from "lucide-react";
import { Drawer } from "@/components/drawer";
import { Button, cx } from "@/components/ui";
import { noteSharing, shareNote, unshareNote } from "@/app/actions/community";

type G = { id: string; name: string; shared: boolean };

/** Choose which of your groups can read this note. Nothing is shared until you tick a group. */
export function ShareNoteDialog({ noteId, open, onClose }: { noteId: string; open: boolean; onClose: () => void }) {
  const [groups, setGroups] = useState<G[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    if (open) noteSharing(noteId).then(setGroups).catch(() => setError("Couldn't load your groups."));
  }, [open, noteId]);

  const toggle = (g: G) =>
    start(async () => {
      setError(null);
      const r = g.shared ? await unshareNote(g.id, noteId) : await shareNote(g.id, noteId);
      if ("error" in r) return setError(r.error);
      setGroups((list) => list?.map((x) => (x.id === g.id ? { ...x, shared: !g.shared } : x)) ?? null);
    });

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Share with a group"
      description="Members of a group you tick can read this note, including later edits. Untick to stop sharing at any time."
      footer={<Button variant="primary" className="w-full" onClick={onClose}>Done</Button>}
    >
      <div className="space-y-2">
        {groups === null ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : groups.length ? (
          <ul className="space-y-2">
            {groups.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={g.shared}
                  disabled={busy}
                  onClick={() => toggle(g)}
                  className={cx(
                    "flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-[15px]",
                    g.shared ? "border-accent bg-accent-soft" : "border-line hover:bg-sunken",
                  )}
                >
                  <span className={cx("grid size-5 place-items-center rounded border", g.shared ? "border-accent bg-accent text-accent-ink" : "border-line-strong")}>
                    {g.shared ? <Check className="size-3.5" /> : null}
                  </span>
                  <Users className="size-4 text-muted" aria-hidden />
                  <span className="flex-1">{g.name}</span>
                  {g.shared ? <span className="text-xs text-accent">Shared</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            You&apos;re not in any groups yet. <Link href="/community" className="text-accent hover:underline">Start or join one</Link>.
          </p>
        )}
        {busy ? <p className="text-sm text-muted" role="status">Saving…</p> : null}
        {error ? <p className="text-sm text-danger">{error}</p> : null}
      </div>
    </Drawer>
  );
}
