import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Sparkles } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { noteCards, scripturesForNotes, topicsForNotes } from "@/lib/queries";
import { touchSeries } from "@/app/actions/series";
import { ScriptureChip } from "@/components/scripture/scripture-chip";
import { NoteGrid } from "@/components/note-card";
import { formatDate, plural } from "@/lib/format";
import type { Series } from "@/lib/types";
import { SeriesManager } from "./manager";
import Link from "next/link";

const UUID = /^[0-9a-f-]{36}$/i;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!UUID.test(id)) return {};
  const { supabase } = await requireUser();
  const { data } = await supabase.from("series").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Series" };
}

export default async function SeriesDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireUser();
  const { data: series } = await supabase.from("series").select("*").eq("id", id).maybeSingle<Series>();
  if (!series) notFound();
  void touchSeries(id);

  const [sermons, available, allSeries] = await Promise.all([
    noteCards(supabase, { seriesId: id, limit: 500 }),
    supabase.from("notes").select("id, title, note_date").eq("note_type", "sermon").is("deleted_at", null).is("series_id", null).order("note_date", { ascending: false }).limit(200),
    supabase.from("series").select("title"),
  ]);
  const ids = sermons.map((s) => s.id);
  const [scriptures, topics] = await Promise.all([scripturesForNotes(supabase, ids), topicsForNotes(supabase, ids)]);

  // Related notes: outside the series but sharing a topic with it.
  let related: Awaited<ReturnType<typeof noteCards>> = [];
  if (topics.length) {
    const { data } = await supabase.from("note_topics").select("note_id").in("topic_id", topics.slice(0, 10).map((t) => t.id));
    const relIds = [...new Set((data ?? []).map((r) => r.note_id))].filter((n) => !ids.includes(n)).slice(0, 6);
    if (relIds.length) related = await noteCards(supabase, { ids: relIds, limit: 6 });
  }

  return (
    <div className="space-y-10">
      <header>
        <Link href="/series" className="text-sm text-muted hover:text-ink">← Series</Link>
        <h1 className="mt-2 font-serif text-4xl tracking-tight">{series.title}</h1>
        <p className="mt-2 text-muted">
          {plural(sermons.length, "sermon")}
          {series.start_date ? ` · ${formatDate(series.start_date)}` : ""}
          {series.end_date ? ` – ${formatDate(series.end_date)}` : ""}
        </p>
        {series.description ? <p className="mt-3 max-w-2xl text-ink-2">{series.description}</p> : null}
      </header>

      <SeriesManager series={series} sermons={sermons} available={available.data ?? []} existingTitles={(allSeries.data ?? []).map((s) => s.title)} />

      <div className="grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 font-serif text-xl">Scriptures in this series</h2>
          {scriptures.length ? (
            <div className="flex flex-wrap gap-2">
              {scriptures.slice(0, 40).map((s) => <ScriptureChip key={s.key} refKey={s.key} meta={s.count > 1 ? `×${s.count}` : undefined} />)}
            </div>
          ) : <p className="text-sm text-muted">None yet.</p>}
        </section>
        <section>
          <h2 className="mb-3 font-serif text-xl">Topics</h2>
          {topics.length ? (
            <div className="flex flex-wrap gap-2">
              {topics.map((t) => (
                <Link key={t.id} href={`/topics/${t.id}`} className="rounded-full border border-line bg-surface px-3 py-1 text-sm hover:border-accent">
                  {t.name} <span className="text-muted">{t.count}</span>
                </Link>
              ))}
            </div>
          ) : <p className="text-sm text-muted">Tag sermons with topics to see them here.</p>}
        </section>
      </div>

      <section className="rounded-xl border border-dashed border-line-strong p-5">
        <h2 className="flex items-center gap-2 font-serif text-xl"><Sparkles className="size-4 text-accent" aria-hidden /> Series overview &amp; key teachings</h2>
        <p className="mt-2 text-sm text-muted">
          An AI overview drawn only from these sermons, with each point linked to its source sermon, is part of the next milestone.
        </p>
      </section>

      {related.length ? (
        <section>
          <h2 className="mb-3 font-serif text-xl">Related notes</h2>
          <NoteGrid notes={related} />
        </section>
      ) : null}
    </div>
  );
}
