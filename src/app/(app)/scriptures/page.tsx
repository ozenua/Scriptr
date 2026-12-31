import type { Metadata } from "next";
import { BookMarked } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { BackLink, EmptyState } from "@/components/ui";
import { BOOK_BY_ID, BOOK_ORDER } from "@/lib/scripture/books";
import { LibraryList, type LibraryEntry } from "./library-list";

export const metadata: Metadata = { title: "Scriptures" };

export default async function ScripturesPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("scripture_library").select("*").limit(5000);
  const rows = data ?? [];

  const entries: LibraryEntry[] = rows
    .map((r) => ({
      key: r.ref_key,
      book: r.book,
      bookName: BOOK_BY_ID[r.book]?.name ?? r.book,
      testament: BOOK_BY_ID[r.book]?.testament ?? "OT",
      noteCount: r.note_count,
      last: r.last_referenced,
      sort: (BOOK_ORDER[r.book] ?? 99) * 1e6 + r.chapter * 1000 + (r.start_verse ?? 0),
    }))
    .sort((a, b) => a.sort - b.sort);

  return (
    <div className="mx-auto max-w-2xl tracking-[-0.02em]">
      <BackLink href="/home" label="Home" />
      <h1 className="mt-5 text-[28px] leading-tight font-bold">Scriptures</h1>
      <p className="mt-2 mb-6 text-[15px] text-ink-secondary">Every passage you have linked, and the notes that cite it.</p>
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
