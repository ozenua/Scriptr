import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { noteCards, scripturesForNotes } from "@/lib/queries";
import { touchSeries } from "@/app/actions/series";
import { ScriptureChip } from "@/components/scripture/scripture-chip";
import { formatDate, plural } from "@/lib/format";
import type { Series } from "@/lib/types";
import { SeriesManager } from "./manager";
import { BackLink } from "@/components/ui";
import { noteTitle } from "@/lib/types";
import { SeriesSummaryPanel } from "@/components/ai/insight-panel";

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
  const scriptures = await scripturesForNotes(supabase, ids);

  return (
    <div className="space-y-8 tracking-[-0.02em]">
      <header>
        <div className="flex items-center gap-3">
          <BackLink href="/notes?type=series" />
          <nav aria-label="Breadcrumb" className="text-[13px] text-ink-faint">
            <Link href="/notes" className="hover:text-ink">My notes</Link> / <Link href="/notes?type=series" className="hover:text-ink">Series</Link>
          </nav>
        </div>
        <h1 className="mt-5 text-2xl leading-[1.4] font-bold tracking-[-0.02em] lg:text-4xl">{series.title}</h1>
        <p className="mt-1 text-[13px] text-ink-faint">
          {sermons.length ? plural(sermons.length, "note") : "No notes yet"}
          {series.start_date ? ` · ${formatDate(series.start_date)}` : ` · created ${formatDate(series.created_at.slice(0, 10))}`}
          {series.end_date ? ` – ${formatDate(series.end_date)}` : ""}
        </p>
        {series.description ? <p className="mt-3 max-w-2xl text-[15px] text-ink-body">{series.description}</p> : null}
      </header>

      <SeriesManager series={series} sermons={sermons} available={available.data ?? []} existingTitles={(allSeries.data ?? []).map((s) => s.title)} />

      {sermons.length ? <section>
        <h2 className="mb-3 text-xl font-semibold">Scriptures in this series</h2>
        {scriptures.length ? (
          <div className="flex flex-wrap gap-2">
            {scriptures.slice(0, 40).map((s) => <ScriptureChip key={s.key} refKey={s.key} meta={s.count > 1 ? `×${s.count}` : undefined} />)}
          </div>
        ) : <p className="text-sm text-ink-faint">None yet.</p>}
      </section> : null}

      {sermons.length ? (
        <SeriesSummaryPanel seriesId={series.id} titles={Object.fromEntries(sermons.map((n) => [n.id, noteTitle(n)]))} />
      ) : null}

    </div>
  );
}
