import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { noteCards, topicsForNotes } from "@/lib/queries";
import { NoteGrid } from "@/components/note-card";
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
  const [notes, nearby, topics] = await Promise.all([
    noteCards(supabase, { ids: exactIds }),
    noteCards(supabase, { ids: nearIds, limit: 12 }),
    topicsForNotes(supabase, exactIds),
  ]);

  return (
    <div className="space-y-10">
      <header>
        <Link href="/scriptures" className="text-sm text-muted hover:text-ink">← Scriptures</Link>
        <h1 className="mt-2 font-serif text-4xl tracking-tight">{formatRef(ref)}</h1>
        {topics.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {topics.map((t) => <Link key={t.id} href={`/topics/${t.id}`} className="rounded-full border border-line bg-surface px-3 py-1 text-sm hover:border-accent">{t.name}</Link>)}
          </div>
        ) : null}
      </header>
      <PassageView refKey={key} />
      <section>
        <h2 className="mb-3 font-serif text-xl">Notes that reference {formatRef(ref)}</h2>
        {notes.length ? <NoteGrid notes={notes} /> : <p className="text-sm text-muted">No notes reference this exact passage yet.</p>}
      </section>
      {nearby.length ? (
        <section>
          <h2 className="mb-3 font-serif text-xl">Nearby passages in your notes</h2>
          <NoteGrid notes={nearby} />
        </section>
      ) : null}
    </div>
  );
}
