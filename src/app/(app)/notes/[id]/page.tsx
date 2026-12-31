import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { getNoteScriptures } from "@/lib/notes/scan";
import { NoteEditor } from "@/components/editor/note-editor";
import { RestoreButton } from "./restore";
import { noteTitle, type Note, type Topic } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!UUID.test(id)) return { title: "Note" };
  const { supabase } = await requireUser();
  const { data } = await supabase.from("notes").select("title, note_type").eq("id", id).maybeSingle();
  return { title: data ? noteTitle(data) : "Note" };
}

export default async function NotePage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ record?: string }>;
}) {
  const { id } = await params;
  const { record } = await searchParams;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireUser();

  // RLS means another user's note simply isn't found (PRD 23: deny access).
  const { data: note } = await supabase.from("notes").select("*").eq("id", id).maybeSingle<Note>();
  if (!note) notFound();

  if (note.deleted_at) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <h1 className="font-semibold text-2xl">This note is in the trash</h1>
        <p className="mt-2 text-muted">“{noteTitle(note)}” was moved to trash. Restore it to keep editing.</p>
        <div className="mt-6 flex justify-center gap-3">
          <RestoreButton id={note.id} />
          <Link href="/trash" className="inline-flex h-10 items-center rounded-md border border-line-strong px-4 text-sm">Go to Trash</Link>
        </div>
      </div>
    );
  }

  const [scriptures, topicsRes, noteTopicsRes, seriesRes] = await Promise.all([
    getNoteScriptures(supabase, id),
    // Tags are for study notes only.
    note.note_type === "study" ? supabase.from("topics").select("id, name, description").order("name") : { data: [] },
    note.note_type === "study" ? supabase.from("note_topics").select("topics(id, name, description)").eq("note_id", id) : { data: [] },
    supabase.from("series").select("id, title").order("title"),
  ]);
  const noteTopics = (noteTopicsRes.data ?? [])
    .map((r) => (Array.isArray(r.topics) ? r.topics[0] : r.topics) as Topic | null)
    .filter((t): t is Topic => !!t);

  return (
    <div className="paper-page">
      <NoteEditor
        key={note.id}
        note={note}
        scriptures={scriptures}
        topics={(topicsRes.data ?? []) as Topic[]}
        noteTopics={noteTopics}
        series={seriesRes.data ?? []}
        autoRecord={record === "1"}
      />
    </div>
  );
}
