import Link from "next/link";
import type { Metadata } from "next";
import { NotebookPen } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { noteCards } from "@/lib/queries";
import { NoteGrid } from "@/components/note-card";
import { NewNoteButton } from "@/components/shell/new-note";
import { EmptyState, PageHeader, cx } from "@/components/ui";
import type { NoteType } from "@/lib/types";

export const metadata: Metadata = { title: "My Notes" };

const TABS: { key: string; label: string; type?: NoteType }[] = [
  { key: "all", label: "All" },
  { key: "sermon", label: "Sermons", type: "sermon" },
  { key: "study", label: "Bible studies", type: "study" },
];

export default async function NotesPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const tab = TABS.find((t) => t.key === type) ?? TABS[0];
  const { supabase } = await requireUser();
  const notes = await noteCards(supabase, { type: tab.type, limit: 200 });

  return (
    <div>
      <PageHeader
        title="My Notes"
        description="Every sermon and study, most recently updated first."
        actions={<><Link href="/search" className="text-sm text-accent hover:underline">Search &amp; filter</Link><div className="w-40 max-md:hidden"><NewNoteButton /></div></>}
      />
      <div className="mb-6 flex gap-1 border-b border-line" role="tablist">
        {TABS.map((t) => (
          <Link
            key={t.key}
            role="tab"
            aria-selected={t.key === tab.key}
            href={t.key === "all" ? "/notes" : `/notes?type=${t.key}`}
            className={cx("-mb-px border-b-2 px-3 py-2 text-sm", t.key === tab.key ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink")}
          >
            {t.label}
          </Link>
        ))}
      </div>
      {notes.length ? (
        <NoteGrid notes={notes} />
      ) : (
        <EmptyState icon={<NotebookPen className="size-5" />} title={tab.type ? `No ${tab.label.toLowerCase()} yet` : "No notes yet"} action={<div className="w-44"><NewNoteButton /></div>}>
          Notes you write will appear here.
        </EmptyState>
      )}
    </div>
  );
}
