import Link from "next/link";
import { BackLink } from "@/components/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { NOTE_TYPE_LABEL, noteTitle, type TiptapDoc } from "@/lib/types";
import { ReadOnlyNote } from "@/components/community/read-only-note";
import { firstName } from "@/lib/community/names";
import { Lock } from "lucide-react";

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
    <article className="content-reading">
      <BackLink href={`/community/groups/${id}`} label={group.name} />
      <header className="mt-4 border-b border-line pb-6">
        <p className="text-sm text-ink-secondary">{meta.join(" · ")}</p>
        <h1 className="mt-1.5 text-[28px] leading-tight font-bold lg:text-[30px]">{noteTitle(n)}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-surface px-4 py-3">
          <Lock className="size-4 shrink-0 text-ink-secondary" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-ink-secondary">
            {n.is_mine ? (
              <>You shared this with {group.name} on {formatDate(n.shared_at.slice(0, 10))}. You can unshare it at any time.</>
            ) : (
              <>
                Shared by <span className="font-medium text-ink">{n.author_name}</span> on {formatDate(n.shared_at.slice(0, 10))}. Read only.{" "}
                {firstName(n.author_name || "They")} can unshare this at any time.
              </>
            )}
          </p>
          {n.is_mine ? (
            <Link href={`/notes/${n.note_id}`} className="inline-flex h-9 items-center rounded-xl bg-sunken px-3 text-sm font-medium hover:bg-sunken-hover">
              Edit your note
            </Link>
          ) : null}
        </div>
      </header>
      <div className="mt-6">
        <ReadOnlyNote content={n.content} />
      </div>
    </article>
  );
}
