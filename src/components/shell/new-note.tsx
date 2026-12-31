"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BookOpen, ChevronDown, Mic2, Plus, AudioLines } from "lucide-react";
import { createNote } from "@/app/actions/notes";
import { cx } from "@/components/ui";
import type { NoteType } from "@/lib/types";

type Look = "default" | "rail" | "fab" | "soft";

export function NewNoteButton({ look = "default", className, seriesId, label }: { look?: Look; className?: string; seriesId?: string; label?: string }) {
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
          "inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:opacity-60",
          look === "fab"
            ? "size-14 rounded-full bg-coral text-on-coral shadow-[0_8px_20px_-4px_rgb(255_124_80/0.45)] hover:bg-coral-hover"
            : look === "rail"
              ? "h-12 w-full rounded-2xl bg-coral px-4 text-[15px] text-on-coral hover:bg-coral-hover"
              : look === "soft"
                ? "h-12 w-full rounded-2xl bg-sunken px-4 text-[15px] text-ink hover:bg-sunken-hover"
              : "h-11 w-full rounded-2xl bg-inverse px-4 text-[15px] text-on-inverse hover:bg-inverse/90",
        )}
      >
        {look !== "soft" ? <Plus className={look === "fab" ? "size-6" : "size-4"} strokeWidth={look === "fab" ? 2.4 : 2} aria-hidden /> : null}
        {look === "fab" ? <span className="sr-only">New note</span> : pending ? "Creating…" : label ?? (seriesId ? "Add sermon" : "New note")}
        {look !== "fab" && !seriesId ? <ChevronDown className="ml-auto size-4 opacity-70" aria-hidden /> : null}
      </button>
      {open ? (
        <div
          role="menu"
          className={cx(
            "anim-menu absolute z-50 w-64 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-xl",
            look === "fab" ? "right-0 bottom-full mb-3" : "left-0 mt-2",
          )}
        >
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
    <button role="menuitem" type="button" onClick={onClick} className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-sunken">
      <span className="mt-0.5 text-accent">{icon}</span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted">{desc}</span>
      </span>
    </button>
  );
}
