import { BackLink } from "@/components/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { noteCards } from "@/lib/queries";
import Link from "next/link";
import { formatDate } from "@/lib/format";
import { cx } from "@/components/ui";
import { noteTitle } from "@/lib/types";
import type { NoteCardData } from "@/lib/queries";
import { formatRef, parseRefKey } from "@/lib/scripture/parse";
import { PassageView } from "./passage-view";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const r = parseRefKey(decodeURIComponent((await params).key));
  return { title: r ? formatRef(r) : "Scripture" };
}

export default async function ScriptureDetail({ params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  const ref = parseRefKey(key);
  if (!ref) notFound();
  const { supabase } = await requireUser();

  // Exact passage, plus other passages in the same chapter range ("nearby").
  const { data: refs } = await supabase
    .from("scripture_references")
    .select("id, ref_key, chapter, end_chapter")
    .eq("book", ref.book)
    .lte("chapter", ref.endChapter)
    .gte("end_chapter", ref.chapter);
  const exact = (refs ?? []).find((r) => r.ref_key === key);
  const { data: links } = refs?.length
    ? await supabase.from("note_scriptures").select("note_id, scripture_reference_id").in("scripture_reference_id", refs.map((r) => r.id)).neq("source_type", "removed")
    : { data: [] as { note_id: string; scripture_reference_id: string }[] };

  const exactIds = [...new Set((links ?? []).filter((l) => l.scripture_reference_id === exact?.id).map((l) => l.note_id))];
  const nearIds = [...new Set((links ?? []).filter((l) => l.scripture_reference_id !== exact?.id).map((l) => l.note_id))].filter((id) => !exactIds.includes(id));
  const [notes, nearby] = await Promise.all([
    noteCards(supabase, { ids: exactIds }),
    noteCards(supabase, { ids: nearIds, limit: 12 }),
  ]);

  const chapterKey = ref.verse !== null && ref.chapter === ref.endChapter ? `${ref.book}.${ref.chapter}` : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6 tracking-[-0.02em]">
      <BackLink href="/scriptures" label="Scriptures" />
      <PassageView refKey={key} title={formatRef(ref)} chapterKey={chapterKey} />
      <section aria-labelledby="cites-h" className="space-y-3">
        <h2 id="cites-h" className="text-[11px] font-semibold text-ink-faint uppercase">
          {notes.length ? `${notes.length} ${notes.length === 1 ? "note cites" : "notes cite"} this` : "No notes cite this exact passage yet"}
        </h2>
        <CiteList notes={notes} />
      </section>
      {nearby.length ? (
        <section aria-labelledby="near-h" className="space-y-3">
          <h2 id="near-h" className="text-[11px] font-semibold text-ink-faint uppercase">Nearby passages in your notes</h2>
          <CiteList notes={nearby} />
        </section>
      ) : null}
    </div>
  );
}

function CiteList({ notes }: { notes: NoteCardData[] }) {
  return (
    <ul className="space-y-3">
      {notes.map((n) => {
        const sermon = n.note_type === "sermon";
        return (
          <li key={n.id}>
            <Link href={`/notes/${n.id}`} className="block space-y-2 rounded-[24px] bg-surface p-[18px] hover:bg-sunken/60">
              <span className="flex items-center justify-between gap-3">
                <span className={cx("rounded-full px-2.5 py-1 text-xs font-medium", sermon ? "bg-accent-soft text-accent" : "bg-study-tint text-study")}>
                  {sermon ? "Sermon" : "Study"}
                </span>
                <span className="text-[13px] text-ink-faint">{formatDate(n.note_date, { day: "numeric", month: "short" })}</span>
              </span>
              <span className="block truncate text-base font-semibold">{noteTitle(n)}</span>
              {n.snippet ? <span className="line-clamp-2 text-[15px] text-ink-secondary">{n.snippet.replace(/<[^>]+>/g, "").replace(/\s+/g, " ")}</span> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
