import Link from "next/link";
import type { Metadata } from "next";
import { Layers } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { EmptyState, PageHeader } from "@/components/ui";
import { NewSeriesPanel } from "@/components/series/series-form";
import { formatDate, plural } from "@/lib/format";

export const metadata: Metadata = { title: "Series" };

export default async function SeriesPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("series")
    .select("id, title, description, start_date, end_date, cover_image, updated_at, notes(id, deleted_at)")
    .order("updated_at", { ascending: false });
  const series = (data ?? []).map((s) => ({ ...s, count: (s.notes ?? []).filter((n) => !n.deleted_at).length }));

  return (
    <div>
      <PageHeader title="Series" description="Collections of sermons that belong to a larger teaching." actions={<NewSeriesPanel existingTitles={series.map((s) => s.title)} />} />
      {series.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {series.map((s) => (
            <Link key={s.id} href={`/series/${s.id}`} className="group overflow-hidden rounded-xl border border-line bg-surface hover:border-line-strong">
              {s.cover_image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.cover_image} alt="" className="h-28 w-full object-cover" />
              ) : (
                <div className="flex h-28 items-end bg-gradient-to-br from-accent-soft to-surface-2 p-4">
                  <Layers className="size-6 text-accent" aria-hidden />
                </div>
              )}
              <div className="p-4">
                <h2 className="font-semibold text-lg group-hover:text-accent">{s.title}</h2>
                <p className="mt-0.5 text-sm text-muted">
                  {plural(s.count, "sermon")}
                  {s.start_date ? ` · ${formatDate(s.start_date, { month: "short", year: "numeric" })}` : ""}
                  {s.end_date ? `–${formatDate(s.end_date, { month: "short", year: "numeric" })}` : ""}
                </p>
                {s.description ? <p className="mt-2 line-clamp-2 text-sm text-ink-2">{s.description}</p> : null}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState icon={<Layers className="size-5" />} title="No series yet">
          Create a series for a teaching programme, then add sermons to it from here or from any sermon note.
        </EmptyState>
      )}
    </div>
  );
}
