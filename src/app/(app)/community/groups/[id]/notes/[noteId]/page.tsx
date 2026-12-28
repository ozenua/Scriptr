import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { NOTE_TYPE_LABEL, noteTitle, type TiptapDoc } from "@/lib/types";
import { ReadOnlyNote } from "@/components/community/read-only-note";

export const metadata: Metadata = { title: "Shared note" };

interface SharedNoteFull {
  note_id: string;
  title: string;
  note_type: "sermon" | "study";
  note_date: string;
  minister_name: string | null;
  location: string | null;
  study_topic: string | null;
  content: TiptapDoc;
  author_name: string;
  shared_at: string;
  is_mine: boolean;
}

export default async function SharedNotePage({ params }: { params: Promise<{ id: string; noteId: string }> }) {
  const { id, noteId } = await params;
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(id) || !uuid.test(noteId)) notFound();
  const { supabase } = await requireUser();
  const [{ data, error }, { data: group }] = await Promise.all([
    supabase.rpc("group_note", { g: id, n: noteId }),
    supabase.from("groups").select("name").eq("id", id).maybeSingle(),
  ]);
  const n = (data as SharedNoteFull[] | null)?.[0];
  if (error || !n || !group) notFound();

  const meta = [
    NOTE_TYPE_LABEL[n.note_type],
    formatDate(n.note_date),
    n.minister_name,
    n.location,
    n.study_topic,
  ].filter(Boolean);

  return (
    <article className="mx-auto max-w-3xl">
      <Link href={`/community/groups/${id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ChevronLeft className="size-4" /> {group.name}
      </Link>
      <header className="mt-3 border-b border-line pb-5">
        <h1 className="font-serif text-3xl tracking-tight">{noteTitle(n)}</h1>
        <p className="mt-2 text-sm text-ink-2">{meta.join(" · ")}</p>
        <p className="mt-1 text-sm text-muted">
          Shared by {n.is_mine ? "you" : n.author_name} on {formatDate(n.shared_at.slice(0, 10))}.
          {n.is_mine ? <> <Link href={`/notes/${n.note_id}`} className="text-accent hover:underline">Edit your note</Link></> : " Read only."}
        </p>
      </header>
      <div className="mt-6">
        <ReadOnlyNote content={n.content} />
      </div>
    </article>
  );
}
