import type { Metadata } from "next";
import { BookMarked } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { EmptyState, PageHeader } from "@/components/ui";
import { BOOK_BY_ID, BOOK_ORDER } from "@/lib/scripture/books";
import { LibraryList, type LibraryEntry } from "./library-list";

export const metadata: Metadata = { title: "Scriptures" };

export default async function ScripturesPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("scripture_library").select("*").limit(5000);
  const rows = data ?? [];

  // Topics per passage: topics of the notes that reference it.
  const { data: links } = await supabase
    .from("note_scriptures")
    .select("scripture_reference_id, note_id")
    .neq("source_type", "removed")
    .in("scripture_reference_id", rows.map((r) => r.id).slice(0, 1000));
  const noteIds = [...new Set((links ?? []).map((l) => l.note_id))];
  const { data: nt } = noteIds.length
    ? await supabase.from("note_topics").select("note_id, topics(name)").in("note_id", noteIds)
    : { data: [] as { note_id: string; topics: unknown }[] };
  const topicsByNote = new Map<string, string[]>();
  for (const r of nt ?? []) {
    const t = (Array.isArray(r.topics) ? r.topics[0] : r.topics) as { name: string } | null;
    if (t) topicsByNote.set(r.note_id, [...(topicsByNote.get(r.note_id) ?? []), t.name]);
  }
  const topicsByRef = new Map<string, Set<string>>();
  for (const l of links ?? []) {
    const s = topicsByRef.get(l.scripture_reference_id) ?? new Set();
    (topicsByNote.get(l.note_id) ?? []).forEach((n) => s.add(n));
    topicsByRef.set(l.scripture_reference_id, s);
  }

  const entries: LibraryEntry[] = rows
    .map((r) => ({
      key: r.ref_key,
      book: r.book,
      bookName: BOOK_BY_ID[r.book]?.name ?? r.book,
      testament: BOOK_BY_ID[r.book]?.testament ?? "OT",
      noteCount: r.note_count,
      last: r.last_referenced,
      topics: [...(topicsByRef.get(r.id) ?? [])].slice(0, 4),
      sort: (BOOK_ORDER[r.book] ?? 99) * 1e6 + r.chapter * 1000 + (r.start_verse ?? 0),
    }))
    .sort((a, b) => a.sort - b.sort);

  return (
    <div>
      <PageHeader title="Scriptures" description="Every passage you've referenced, across all your notes." />
      {entries.length ? (
        <LibraryList entries={entries} />
      ) : (
        <EmptyState icon={<BookMarked className="size-5" />} title="No scriptures yet">
          When you write a reference like Romans 8:28 in a note, it&apos;s added to your library automatically.
        </EmptyState>
      )}
    </div>
  );
}
