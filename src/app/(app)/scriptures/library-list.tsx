"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatRef, parseRefKey } from "@/lib/scripture/parse";
import { formatDate, plural } from "@/lib/format";
import { cx, inputClass } from "@/components/ui";

export interface LibraryEntry {
  key: string;
  book: string;
  bookName: string;
  testament: "OT" | "NT";
  noteCount: number;
  last: string | null;
  topics: string[];
  sort: number;
}

export function LibraryList({ entries }: { entries: LibraryEntry[] }) {
  const [q, setQ] = useState("");
  const [t, setT] = useState<"all" | "OT" | "NT">("all");
  const [sort, setSort] = useState<"canon" | "count" | "recent">("canon");

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = entries.filter(
      (e) =>
        (t === "all" || e.testament === t) &&
        (!needle || label(e.key).toLowerCase().includes(needle) || e.topics.some((x) => x.toLowerCase().includes(needle))),
    );
    if (sort === "count") list = [...list].sort((a, b) => b.noteCount - a.noteCount);
    if (sort === "recent") list = [...list].sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
    if (sort !== "canon") return [{ book: "", items: list }];
    const m = new Map<string, LibraryEntry[]>();
    list.forEach((e) => m.set(e.bookName, [...(m.get(e.bookName) ?? []), e]));
    return [...m.entries()].map(([book, items]) => ({ book, items }));
  }, [entries, q, t, sort]);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <label htmlFor="lib-q" className="sr-only">Filter scriptures</label>
        <input id="lib-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by passage or topic" className={cx(inputClass, "h-9 max-w-xs")} />
        <div className="flex rounded-md border border-line-strong p-0.5 text-sm" role="group" aria-label="Testament">
          {(["all", "OT", "NT"] as const).map((x) => (
            <button key={x} onClick={() => setT(x)} aria-pressed={t === x} className={cx("rounded px-2.5 py-1", t === x ? "bg-surface-2 font-medium" : "text-muted")}>
              {x === "all" ? "All" : x === "OT" ? "Old Testament" : "New Testament"}
            </button>
          ))}
        </div>
        <label htmlFor="lib-sort" className="ml-auto text-sm text-muted">Sort</label>
        <select id="lib-sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={cx(inputClass, "h-9 w-auto")}>
          <option value="canon">Bible order</option>
          <option value="count">Most referenced</option>
          <option value="recent">Most recent</option>
        </select>
      </div>

      {groups.every((g) => !g.items.length) ? <p className="text-sm text-muted">Nothing matches that filter.</p> : null}
      <div className="space-y-8">
        {groups.filter((g) => g.items.length).map((g) => (
          <section key={g.book || "all"}>
            {g.book ? <h2 className="mb-2 font-serif text-lg text-ink-2">{g.book}</h2> : null}
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {g.items.map((e) => (
                <li key={e.key}>
                  <Link href={`/scriptures/${encodeURIComponent(e.key)}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-surface-2/50">
                    <span className="min-w-40 font-medium text-scripture">{label(e.key)}</span>
                    <span className="text-sm text-ink-2">{plural(e.noteCount, "note")}</span>
                    <span className="flex flex-1 flex-wrap gap-1">
                      {e.topics.map((x) => <span key={x} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-ink-2">{x}</span>)}
                    </span>
                    {e.last ? <span className="text-xs text-muted">Last {formatDate(e.last)}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function label(k: string) {
  const r = parseRefKey(k);
  return r ? formatRef(r) : k;
}
