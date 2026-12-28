import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { activityForRange, localToday, noteCards } from "@/lib/queries";
import { ActivityGrid, type ActivityFilter } from "@/components/activity-grid";
import { NoteGrid } from "@/components/note-card";
import { PageHeader, cx } from "@/components/ui";
import { formatDate, plural } from "@/lib/format";

export const metadata: Metadata = { title: "Timeline" };

export default async function Timeline({ searchParams }: { searchParams: Promise<{ year?: string; type?: string; day?: string }> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireUser();
  const { data: prefs } = await supabase.from("user_preferences").select("timezone").eq("user_id", user.id).maybeSingle();
  const today = localToday(prefs?.timezone ?? "UTC");
  const thisYear = Number(today.slice(0, 4));
  const year = Math.min(thisYear, Math.max(1900, Number(sp.year) || thisYear));
  const filter: ActivityFilter = sp.type === "sermon" || sp.type === "study" ? sp.type : "all";
  const from = `${year}-01-01`;
  const to = year === thisYear ? today : `${year}-12-31`;
  const day = sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : null;

  const days = await activityForRange(supabase, from, to);
  const totals = [...days.values()].reduce(
    (t, d) => ({ all: t.all + d.total, sermon: t.sermon + d.sermon, study: t.study + d.study, days: t.days + (d.total ? 1 : 0) }),
    { all: 0, sermon: 0, study: 0, days: 0 },
  );
  const { data: first } = await supabase.from("activity_logs").select("activity_date").order("activity_date").limit(1);
  const minYear = first?.[0] ? Number(first[0].activity_date.slice(0, 4)) : thisYear;

  let dayNotes: Awaited<ReturnType<typeof noteCards>> = [];
  if (day) {
    let q = supabase.from("activity_logs").select("note_id").eq("activity_date", day);
    if (filter !== "all") q = q.eq("note_type", filter);
    const { data } = await q;
    dayNotes = await noteCards(supabase, { ids: [...new Set((data ?? []).map((r) => r.note_id).filter(Boolean))] });
  }

  const qs = (p: Record<string, string | number | null>) => {
    const u = new URLSearchParams();
    const merged = { year, type: filter === "all" ? null : filter, day, ...p };
    Object.entries(merged).forEach(([k, v]) => v !== null && v !== undefined && u.set(k, String(v)));
    return `/timeline?${u}`;
  };

  return (
    <div>
      <PageHeader title="Timeline" description="The days you spent with sermons and scripture." />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Link aria-label="Previous year" href={qs({ year: year - 1, day: null })} className={cx("grid size-9 place-items-center rounded-md border border-line-strong hover:bg-surface-2", year <= minYear && "pointer-events-none opacity-30")}>
            <ChevronLeft className="size-4" />
          </Link>
          <span className="w-16 text-center font-serif text-xl tabular-nums">{year}</span>
          <Link aria-label="Next year" href={qs({ year: year + 1, day: null })} className={cx("grid size-9 place-items-center rounded-md border border-line-strong hover:bg-surface-2", year >= thisYear && "pointer-events-none opacity-30")}>
            <ChevronRight className="size-4" />
          </Link>
        </div>
        <div className="flex rounded-md border border-line-strong p-0.5 text-sm" role="group" aria-label="Activity type">
          {([["all", "All activity"], ["sermon", "Sermons"], ["study", "Bible studies"]] as const).map(([k, l]) => (
            <Link key={k} href={qs({ type: k === "all" ? null : k })} aria-current={filter === k ? "true" : undefined} className={cx("rounded px-2.5 py-1", filter === k ? "bg-surface-2 font-medium" : "text-muted hover:text-ink")}>
              {l}
            </Link>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <ActivityGrid from={from} to={to} days={days} filter={filter} selected={day} hrefFor={(d) => qs({ day: d })} cell={13} />
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 border-t border-line pt-4 text-sm">
          <Stat label="Activities" value={filter === "all" ? totals.all : totals[filter]} />
          <Stat label="Sermon notes" value={totals.sermon} />
          <Stat label="Bible studies" value={totals.study} />
          <Stat label="Days with study" value={totals.days} />
        </dl>
      </div>

      {day ? (
        <section className="mt-10">
          <div className="mb-3 flex items-baseline gap-3">
            <h2 className="font-serif text-xl">{formatDate(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2>
            <span className="text-sm text-muted">{plural(dayNotes.length, "note")}</span>
            <Link href={qs({ day: null })} className="ml-auto text-sm text-muted hover:text-ink">Clear</Link>
          </div>
          {dayNotes.length ? <NoteGrid notes={dayNotes} /> : <p className="text-sm text-muted">No notes for this day{filter !== "all" ? " with this filter" : ""}.</p>}
        </section>
      ) : (
        <p className="mt-6 text-sm text-muted">Select a highlighted day to see its notes. Creating a note counts once; edits count at most once a day per note.</p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="font-serif text-2xl tabular-nums">{value}</dd>
    </div>
  );
}
