import Link from "next/link";
import { BookMarked, BookOpen, Mic2 } from "lucide-react";
import type { NoteCardData } from "@/lib/queries";
import { formatDate, plural } from "@/lib/format";
import { NOTE_TYPE_LABEL, noteTitle } from "@/lib/types";

export function NoteCard({ note, showSnippet = true }: { note: NoteCardData; showSnippet?: boolean }) {
  const Icon = note.note_type === "sermon" ? Mic2 : BookOpen;
  return (
    <Link
      href={`/notes/${note.id}`}
      className="group flex flex-col rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-surface-2/40"
    >
      <div className="flex items-center gap-2 text-xs text-muted">
        <Icon className="size-3.5" aria-hidden />
        <span>{NOTE_TYPE_LABEL[note.note_type]}</span>
        <span aria-hidden>·</span>
        <time dateTime={note.note_date}>{formatDate(note.note_date)}</time>
      </div>
      <h3 className="mt-2 line-clamp-2 font-serif text-lg leading-snug group-hover:text-accent">{noteTitle(note)}</h3>
      {(note.series || note.minister_name) ? (
        <p className="mt-1 truncate text-sm text-ink-2">
          {[note.series?.title, note.minister_name].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      {showSnippet && note.snippet ? (
        <p
          className="mt-2 line-clamp-2 text-sm text-muted [&_mark]:rounded-sm [&_mark]:bg-scripture-bg [&_mark]:text-ink"
          // Snippets come from Postgres ts_headline over the user's own text; only <mark> is introduced.
          dangerouslySetInnerHTML={{ __html: escapeExceptMark(note.snippet) }}
        />
      ) : null}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
        {note.topics.slice(0, 3).map((t) => (
          <span key={t.id} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-ink-2">{t.name}</span>
        ))}
        {note.topics.length > 3 ? <span className="text-xs text-muted">+{note.topics.length - 3}</span> : null}
        {note.scriptureCount ? (
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-scripture">
            <BookMarked className="size-3.5" aria-hidden />
            {plural(note.scriptureCount, "scripture")}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

function escapeExceptMark(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/&lt;mark&gt;/g, "<mark>")
    .replace(/&lt;\/mark&gt;/g, "</mark>");
}

export function NoteGrid({ notes }: { notes: NoteCardData[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {notes.map((n) => (
        <NoteCard key={n.id} note={n} />
      ))}
    </div>
  );
}
