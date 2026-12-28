"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BookOpen, ChevronDown, Mic2, Plus, AudioLines } from "lucide-react";
import { createNote } from "@/app/actions/notes";
import { cx } from "@/components/ui";
import type { NoteType } from "@/lib/types";

export function NewNoteButton({ compact, className, seriesId }: { compact?: boolean; className?: string; seriesId?: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const make = (t: NoteType) => start(() => createNote(t, { seriesId }));

  return (
    <div ref={ref} className={cx("relative", className)}>
      <button
        type="button"
        onClick={() => (seriesId ? make("sermon") : setOpen((o) => !o))}
        aria-haspopup={seriesId ? undefined : "menu"}
        aria-expanded={seriesId ? undefined : open}
        disabled={pending}
        className={cx(
          "inline-flex h-10 items-center justify-center gap-2 rounded-md bg-accent font-medium text-accent-ink hover:opacity-90 disabled:opacity-60",
          compact ? "w-10" : "w-full px-4 text-sm",
        )}
      >
        <Plus className="size-4" aria-hidden />
        {compact ? <span className="sr-only">New note</span> : pending ? "Creating…" : seriesId ? "Add sermon" : "New note"}
        {!compact && !seriesId ? <ChevronDown className="ml-auto size-4 opacity-70" aria-hidden /> : null}
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-lg border border-line bg-surface p-1 shadow-xl md:left-0 md:right-auto">
          <MenuItem icon={<Mic2 className="size-4" />} title="Sermon note" desc="Notes from a message you heard" onClick={() => make("sermon")} />
          <MenuItem icon={<BookOpen className="size-4" />} title="Bible study" desc="Your own study session" onClick={() => make("study")} />
          <MenuItem icon={<AudioLines className="size-4" />} title="Record a sermon" desc="Start a sermon note with a recording" onClick={() => start(() => createNote("sermon", { record: true }))} />
        </div>
      ) : null}
    </div>
  );
}

function MenuItem({ icon, title, desc, onClick }: { icon: React.ReactNode; title: string; desc: string; onClick: () => void }) {
  return (
    <button role="menuitem" type="button" onClick={onClick} className="flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left hover:bg-surface-2">
      <span className="mt-0.5 text-accent">{icon}</span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted">{desc}</span>
      </span>
    </button>
  );
}
