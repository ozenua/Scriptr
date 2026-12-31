"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import { formatRef, parseRefKey } from "@/lib/scripture/parse";
import { formatDate, plural } from "@/lib/format";
import { cx } from "@/components/ui";

export interface LibraryEntry {
  key: string;
  book: string;
  bookName: string;
  testament: "OT" | "NT";
  noteCount: number;
  last: string | null;
  sort: number;
}

const SORTS = { count: "Most referenced", recent: "Most recent", canon: "Bible order" } as const;
type Sort = keyof typeof SORTS;

/** SCRIPTURES / library (mobile design): search, sort pill, one list, then books to filter by. */
export function LibraryList({ entries }: { entries: LibraryEntry[] }) {
  const [q, setQ] = useState("");
  const [book, setBook] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("count");

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = entries.filter((e) => (!book || e.book === book) && (!needle || label(e.key).toLowerCase().includes(needle)));
    if (sort === "count") return [...out].sort((a, b) => b.noteCount - a.noteCount || a.sort - b.sort);
    if (sort === "recent") return [...out].sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
    return out;
  }, [entries, q, book, sort]);

  const books = useMemo(() => {
    const m = new Map<string, { book: string; name: string; count: number }>();
    for (const e of entries) {
      const b = m.get(e.book) ?? { book: e.book, name: e.bookName, count: 0 };
      b.count += e.noteCount;
      m.set(e.book, b);
    }
    return [...m.values()].sort((a, b) => b.count - a.count);
  }, [entries]);

  return (
    <div className="space-y-4">
      <label className="flex h-14 items-center gap-3 rounded-2xl bg-surface px-4">
        <Search className="size-[18px] shrink-0 text-ink-faint" aria-hidden />
        <span className="sr-only">Find a book or verse</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a book or verse" className="min-w-0 flex-1 bg-transparent text-base placeholder:text-ink-faint focus:outline-none" />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative inline-flex h-10 items-center rounded-full bg-surface pr-9 pl-3.5 text-sm font-medium">
          <span className="sr-only">Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="appearance-none bg-transparent focus:outline-none">
            {Object.entries(SORTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 size-4" aria-hidden />
        </label>
        {book ? (
          <button type="button" onClick={() => setBook(null)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-inverse px-3.5 text-sm font-medium text-on-inverse">
            {books.find((b) => b.book === book)?.name} <X className="size-3.5" aria-label="Clear book filter" />
          </button>
        ) : null}
      </div>

      {list.length ? (
        <ul className="divide-y divide-hairline rounded-[24px] bg-surface">
          {list.map((e) => (
            <li key={e.key}>
              <Link href={`/scriptures/${encodeURIComponent(e.key)}`} className="flex items-center gap-3 px-4 py-4 hover:bg-sunken/60">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold">{label(e.key)}</span>
                  {e.last ? <span className="block truncate text-[13px] text-ink-faint">Last on {formatDate(e.last, { day: "numeric", month: "long" })}</span> : null}
                </span>
                <span className="shrink-0 rounded-full bg-sunken px-2.5 py-1 text-xs font-medium text-ink-secondary">{plural(e.noteCount, "note")}</span>
                <ChevronRight className="size-4 shrink-0 text-ink-faint" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-sm text-ink-faint">Nothing matches that search.</p>
      )}

      <section aria-labelledby="by-book" className="space-y-3 pt-2">
        <h2 id="by-book" className="text-[11px] font-semibold text-ink-faint uppercase">By book</h2>
        <ul className="flex flex-wrap gap-2">
          {books.map((b) => (
            <li key={b.book}>
              <button
                type="button"
                aria-pressed={book === b.book}
                onClick={() => setBook(book === b.book ? null : b.book)}
                className={cx("inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium", book === b.book ? "bg-inverse text-on-inverse" : "bg-surface hover:bg-sunken")}
              >
                {b.name} <span className={book === b.book ? "opacity-70" : "text-ink-faint"}>{b.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function label(k: string) {
  const r = parseRefKey(k);
  return r ? formatRef(r) : k;
}
