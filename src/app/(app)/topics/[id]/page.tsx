import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Sparkles } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { noteCards, scripturesForNotes, topicsForNotes } from "@/lib/queries";
import { NoteGrid } from "@/components/note-card";
import { ScriptureChip } from "@/components/scripture/scripture-chip";
import { plural } from "@/lib/format";
import { TopicManager } from "./manager";

const UUID = /^[0-9a-f-]{36}$/i;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!UUID.test(id)) return {};
  const { supabase } = await requireUser();
  const { data } = await supabase.from("topics").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Topic" };
}

export default async function TopicDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireUser();
  const { data: topic } = await supabase.from("topics").select("id, name, description").eq("id", id).maybeSingle();
  if (!topic) notFound();

  const [{ data: links }, { data: others }] = await Promise.all([
    supabase.from("note_topics").select("note_id").eq("topic_id", id),
    supabase.from("topics").select("id, name").neq("id", id).order("name"),
  ]);
  const ids = (links ?? []).map((l) => l.note_id);
  const notes = await noteCards(supabase, { ids, limit: 500 });
  const liveIds = notes.map((n) => n.id);
  const [scriptures, coTopics] = await Promise.all([scripturesForNotes(supabase, liveIds), topicsForNotes(supabase, liveIds)]);
  const sermons = notes.filter((n) => n.note_type === "sermon");
  const studies = notes.filter((n) => n.note_type === "study");
  const series = [...new Map(notes.filter((n) => n.series).map((n) => [n.series!.id, n.series!])).values()];
  const related = coTopics.filter((t) => t.id !== id).slice(0, 12);

  return (
    <div className="space-y-10">
      <header>
        <Link href="/topics" className="text-sm text-muted hover:text-ink">← Topics</Link>
        <h1 className="mt-2 font-serif text-4xl tracking-tight">{topic.name}</h1>
        <p className="mt-2 text-muted">{plural(sermons.length, "sermon")} · {plural(studies.length, "Bible study", "Bible studies")}</p>
        {topic.description ? <p className="mt-3 max-w-2xl text-ink-2">{topic.description}</p> : null}
        <TopicManager topic={topic} others={others ?? []} />
      </header>

      <section className="rounded-xl border border-dashed border-line-strong p-5">
        <h2 className="flex items-center gap-2 font-serif text-xl"><Sparkles className="size-4 text-accent" aria-hidden /> What your notes say about {topic.name}</h2>
        <p className="mt-2 text-sm text-muted">A summary across these notes, with every point traced to its source note, is part of the next milestone.</p>
      </section>

      <Group title="Sermons" notes={sermons} empty="No sermons with this topic yet." />
      <Group title="Bible studies" notes={studies} empty="No Bible studies with this topic yet." />

      <div className="grid gap-10 lg:grid-cols-3">
        <section>
          <h2 className="mb-3 font-serif text-xl">Scriptures</h2>
          {scriptures.length ? (
            <div className="flex flex-wrap gap-2">{scriptures.slice(0, 30).map((s) => <ScriptureChip key={s.key} refKey={s.key} meta={s.count > 1 ? `×${s.count}` : undefined} />)}</div>
          ) : <p className="text-sm text-muted">None yet.</p>}
        </section>
        <section>
          <h2 className="mb-3 font-serif text-xl">Series</h2>
          {series.length ? (
            <ul className="space-y-1">{series.map((s) => <li key={s.id}><Link href={`/series/${s.id}`} className="text-accent hover:underline">{s.title}</Link></li>)}</ul>
          ) : <p className="text-sm text-muted">Not part of any series.</p>}
        </section>
        <section>
          <h2 className="mb-3 font-serif text-xl">Related topics</h2>
          {related.length ? (
            <div className="flex flex-wrap gap-2">
              {related.map((t) => <Link key={t.id} href={`/topics/${t.id}`} className="rounded-full border border-line bg-surface px-3 py-1 text-sm hover:border-accent">{t.name}</Link>)}
            </div>
          ) : <p className="text-sm text-muted">Topics that appear alongside this one will show here.</p>}
        </section>
      </div>
    </div>
  );
}

function Group({ title, notes, empty }: { title: string; notes: Awaited<ReturnType<typeof noteCards>>; empty: string }) {
  return (
    <section>
      <h2 className="mb-3 font-serif text-xl">{title}</h2>
      {notes.length ? <NoteGrid notes={notes} /> : <p className="text-sm text-muted">{empty}</p>}
    </section>
  );
}
