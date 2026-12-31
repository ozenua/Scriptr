import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ChevronDown, ChevronRight, Layers, NotebookPen, Search } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { noteCards, type NoteCardData } from "@/lib/queries";
import { NoteCard } from "@/components/note-card";
import { NewNoteButton } from "@/components/shell/new-note";
import { NewSeriesPanel } from "@/components/series/series-form";
import { EmptyState, Tabs } from "@/components/ui";
import { formatDate, plural } from "@/lib/format";

export const metadata: Metadata = { title: "My Notes" };

/** MY NOTES (mobile design): Notes = every note, Studies = Bible studies, Series = the series list. */
const TABS = [
  { key: "notes", label: "Notes" },
  { key: "study", label: "Studies" },
  { key: "series", label: "Series" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const SORTS = { newest: "Newest first", oldest: "Oldest first" } as const;
type Sort = keyof typeof SORTS;

function notesHref(t: TabKey, s: Sort) {
  const q = new URLSearchParams();
  if (t !== "notes") q.set("type", t);
  if (s !== "newest" && t !== "series") q.set("sort", s);
  const qs = q.toString();
  return qs ? `/notes?${qs}` : "/notes";
}

export default async function NotesPage({ searchParams }: { searchParams: Promise<{ type?: string; sort?: string }> }) {
  const sp = await searchParams;
  // Old links: ?type=sermon used to be its own tab; it now shows every note.
  const tab: TabKey = sp.type === "study" || sp.type === "series" ? sp.type : "notes";
  const sort: Sort = sp.sort === "oldest" ? "oldest" : "newest";
  const { supabase } = await requireUser();

  return (
    <div className="tracking-[-0.02em]">
      <header className="mb-4 flex h-[46px] items-center justify-between">
        <h1 className="text-[28px] leading-[1.4] font-bold">My notes</h1>
        <Link href="/search" aria-label="Search notes" className="grid size-[46px] place-items-center rounded-full bg-surface text-ink hover:bg-sunken">
          <Search className="size-[21px]" aria-hidden />
        </Link>
      </header>
      <Tabs label="My notes" items={TABS.map((t) => ({ href: notesHref(t.key, sort), label: t.label, active: t.key === tab }))} />

      {tab === "series" ? (
        <SeriesList supabase={supabase} />
      ) : (
        <NoteList supabase={supabase} study={tab === "study"} sort={sort} sortHref={notesHref(tab, sort === "newest" ? "oldest" : "newest")} />
      )}
    </div>
  );
}

async function NoteList({ supabase, study, sort, sortHref }: { supabase: SupabaseClient; study: boolean; sort: Sort; sortHref: string }) {
  const notes = await noteCards(supabase, { type: study ? "study" : undefined, order: sort, limit: 200 });
  if (!notes.length)
    return (
      <EmptyState icon={<NotebookPen className="size-5" />} title={study ? "No Bible studies yet" : "No notes yet"} action={<div className="w-44"><NewNoteButton /></div>}>
        Notes you write will appear here.
      </EmptyState>
    );
  return (
    <>
      <MetaRow count={study ? plural(notes.length, "study", "studies") : plural(notes.length, "note")}>
        <Link
          href={sortHref}
          className="flex h-[30px] items-center gap-1.5 rounded-full bg-surface pr-2.5 pl-3 text-[13px] font-medium text-ink hover:bg-sunken"
          aria-label={`${SORTS[sort]}. Change the order`}
        >
          {SORTS[sort]}
          <ChevronDown className="size-[13px]" aria-hidden />
        </Link>
      </MetaRow>
      <div className="space-y-3 sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0 xl:grid-cols-3">
        {groupByDay(notes).map((g) => (
          <section key={g.date} aria-label={g.label} className="contents">
            <h2 className="pt-2 pb-0.5 text-[15px] leading-[1.4] font-semibold text-ink-faint sm:col-span-full">{g.label}</h2>
            {g.notes.map((n) => <NoteCard key={n.id} note={n} />)}
          </section>
        ))}
      </div>
    </>
  );
}

async function SeriesList({ supabase }: { supabase: SupabaseClient }) {
  const { data } = await supabase.from("series").select("id, title, updated_at, notes(id, deleted_at)").order("updated_at", { ascending: false });
  const series = (data ?? []).map((s) => ({ ...s, count: (s.notes ?? []).filter((n) => !n.deleted_at).length }));
  return (
    <>
      <MetaRow count={plural(series.length, "series", "series")} />
      {series.length ? (
        <ul className="overflow-hidden rounded-[24px] bg-surface">
          {series.map((s) => (
            <li key={s.id} className="border-b border-hairline last:border-0">
              <Link href={`/series/${s.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-sunken/60">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base leading-[1.4] font-medium text-ink">{s.title}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-faint">
                    <Layers className="size-[15px] text-coral" aria-hidden />
                    {plural(s.count, "note")}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-ink-faint" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<Layers className="size-5" />} title="No series yet">
          Group the sermons of a teaching or conference together.
        </EmptyState>
      )}
      <div className="mt-5 flex justify-center">
        <NewSeriesPanel trigger="link" existingTitles={series.map((s) => s.title)} />
      </div>
    </>
  );
}

function MetaRow({ count, children }: { count: string; children?: ReactNode }) {
  return (
    <div className="-mt-2 mb-3 flex min-h-[30px] items-center justify-between">
      <p className="text-sm text-ink-faint">{count}</p>
      {children}
    </div>
  );
}

/** "Today", "Yesterday", "28 December", or "28 December 2025" for other years. */
function groupByDay(notes: NoteCardData[]) {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const year = today.slice(0, 4);
  const groups: { date: string; label: string; notes: NoteCardData[] }[] = [];
  for (const n of notes) {
    const d = n.note_date.slice(0, 10);
    let g = groups[groups.length - 1];
    if (!g || g.date !== d) {
      const label =
        d === today ? "Today" : d === yesterday ? "Yesterday" : formatDate(d, d.startsWith(year) ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" });
      g = { date: d, label, notes: [] };
      groups.push(g);
    }
    g.notes.push(n);
  }
  return groups;
}
