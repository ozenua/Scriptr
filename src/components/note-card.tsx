import Link from "next/link";
import { BookOpen, Mic } from "lucide-react";
import { cx } from "@/components/ui";
import { formatRef, parseRefKey } from "@/lib/scripture/parse";
import type { NoteCardData } from "@/lib/queries";
import { formatDate, plural } from "@/lib/format";
import { NOTE_TYPE_LABEL, noteTitle } from "@/lib/types";

/** Note card from the mobile design (MY NOTES): title, one meta line, one line of text, chips. */
export function NoteCard({ note, showSnippet = true }: { note: NoteCardData; showSnippet?: boolean }) {
  const sermon = note.note_type === "sermon";
  const Icon = sermon ? Mic : BookOpen;
  const meta = sermon ? note.minister_name || "Sermon" : passageLabel(note.primary_scripture) || "Bible study";
  const tags = sermon ? [] : note.topics;
  const chips = [
    ...(note.series ? [{ key: "series", label: note.series.title }] : []),
    ...tags.slice(0, 2).map((t) => ({ key: t.id, label: t.name })),
    ...(note.scriptureCount ? [{ key: "verses", label: plural(note.scriptureCount, "verse") }] : []),
  ];
  return (
    <Link
      href={`/notes/${note.id}`}
      className="group flex min-w-0 flex-col gap-2.5 rounded-[24px] bg-surface px-[18px] pt-[18px] pb-4 tracking-[-0.02em] transition-colors hover:bg-sunken/60"
    >
      <h3 className="truncate text-base leading-[1.4] font-semibold text-ink">{noteTitle(note)}</h3>
      <p className="flex min-w-0 items-center gap-2 text-sm leading-[1.4] text-ink-faint">
        <Icon className={cx("size-[15px] shrink-0", sermon ? "text-coral" : "text-study")} aria-hidden />
        <span className="truncate">{meta}</span>
        <span className="sr-only">· {NOTE_TYPE_LABEL[note.note_type]} · {formatDate(note.note_date)}</span>
      </p>
      {showSnippet && note.snippet ? (
        <p
          className="truncate text-[15px] leading-normal text-ink-body [&_mark]:rounded-sm [&_mark]:bg-scripture-bg [&_mark]:text-ink"
          // Snippets come from Postgres ts_headline over the user's own text; only <mark> is introduced.
          dangerouslySetInnerHTML={{ __html: escapeExceptMark(note.snippet.replace(/\s+/g, " ")) }}
        />
      ) : null}
      {chips.length ? (
        <div className="flex min-w-0 gap-1.5 overflow-hidden pt-0.5">
          {chips.map((c) => (
            <span key={c.key} className="flex h-[26px] shrink-0 items-center rounded-full bg-sunken px-2.5 text-xs font-medium text-ink-secondary last:shrink">
              <span className="truncate">{c.label}</span>
            </span>
          ))}
        </div>
      ) : null}
    </Link>
  );
}

/** Primary scripture is stored as a ref key (EXO.19.17); show it as "Exodus 19:17". */
function passageLabel(key: string | null) {
  if (!key) return null;
  const ref = parseRefKey(key);
  return ref ? formatRef(ref) : key;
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
