import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ChevronRight, Library, NotebookPen, Zap } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadProgress } from "@/lib/progress/load";
import { earnedBadges, nextBadges, type Progress } from "@/lib/progress/compute";
import { activityForRange } from "@/lib/queries";
import { cx } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { BadgeCoin } from "@/components/progress/badge-coin";
import { NewBadges } from "@/components/progress/new-badges";

export const metadata: Metadata = { title: "Progress" };

const DAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];
const weekday = (d: string) => new Date(d + "T00:00:00Z").getUTCDay();

/** PROGRESS (mobile design): streak card, 8-week activity, all-time totals, badges. */
export default async function ProgressPage() {
  const { supabase, user } = await requireUser();
  const loaded = await loadProgress(supabase, user.id);
  if (!loaded) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-[28px] font-bold">Progress</h1>
        <p className="text-ink-secondary">Progress tracking is being set up. Check back shortly.</p>
      </div>
    );
  }
  const { progress: p, prefs, fresh } = loaded;
  const earned = earnedBadges(p.badges);
  const next = nextBadges(p.badges, 1)[0];
  const t = p.totals;
  const activity = await activityForRange(supabase, p.recentWeeks[0].start, p.today);

  return (
    <div className="mx-auto max-w-2xl space-y-4 tracking-[-0.02em]">
      <h1 className="mb-6 text-[28px] leading-tight font-bold">Progress</h1>
      <NewBadges badges={fresh} />

      <StreakHero p={p} goal={prefs.weeklyGoal} />

      <section aria-labelledby="act-h" className="space-y-4 rounded-[24px] bg-surface p-5">
        <div className="flex items-center justify-between">
          <h2 id="act-h" className="text-base font-semibold">Study activity</h2>
          <span className="text-[13px] text-ink-faint">Last 8 weeks</span>
        </div>
        {/* Columns are weeks, rows are days of the week. */}
        <div className="grid grid-flow-col grid-cols-8 grid-rows-7 gap-2" role="img" aria-label={`${p.recentWeeks.reduce((s, w) => s + w.active, 0)} study days in the last 8 weeks`}>
          {p.recentWeeks.flatMap((w) =>
            w.days.map((d) => {
              const n = activity.get(d.date)?.total ?? 0;
              const isToday = d.date === p.today;
              return (
                <span
                  key={d.date}
                  title={`${formatDate(d.date)}: ${n ? `${n} ${n === 1 ? "activity" : "activities"}` : "rest day"}`}
                  className={cx(
                    "aspect-square rounded-[8px]",
                    d.future
                      ? "bg-[var(--heat-0)] opacity-50"
                      : isToday && !n
                        ? "border-2 border-dashed border-coral"
                        : !n
                          ? "bg-[var(--heat-0)]"
                          : n === 1
                            ? "bg-[var(--heat-1)]"
                            : n <= 3
                              ? "bg-[var(--heat-2)]"
                              : "bg-[var(--heat-3)]",
                  )}
                />
              );
            }),
          )}
        </div>
        <p className="text-[13px] text-ink-faint">Rest days are grey. Darker squares mean more writing that day.</p>
      </section>

      <section aria-labelledby="all-h" className="space-y-3 pt-2">
        <h2 id="all-h" className="text-[11px] font-semibold text-ink-faint uppercase">All time</h2>
        <dl className="grid grid-cols-2 gap-3">
          {(
            [
              ["days written", t.activeDays, Zap],
              ["notes", t.notes, NotebookPen],
              ["scriptures", t.scriptures, BookOpen],
              ["books", t.books, Library],
            ] as const
          ).map(([label, n, Icon]) => (
            <div key={label} className="flex flex-col-reverse rounded-[24px] bg-surface p-5">
              <dt className="mt-1 text-sm text-ink-secondary">{label}</dt>
              <dd className="flex items-center gap-2 text-[28px] leading-none font-bold tabular-nums">
                {n} <Icon className="size-4 text-ink-faint" aria-hidden />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="badges-h" className="space-y-4 rounded-[24px] bg-surface p-5">
        <Link href="/progress/badges" className="flex items-center justify-between">
          <h2 id="badges-h" className="text-base font-semibold">Badges</h2>
          <span className="inline-flex items-center gap-1 text-[13px] text-ink-faint">
            {earned.length} of {p.badges.length} <ChevronRight className="size-4" aria-hidden />
          </span>
        </Link>
        {earned.length ? (
          <ul className="flex -space-x-2" aria-label="Badges earned">
            {earned.slice(0, 6).map((b) => (
              <li key={b.id} className="rounded-full ring-2 ring-surface">
                <Link href={`/progress/badges/${b.id}`} aria-label={b.name}><BadgeCoin group={b.group} size={44} /></Link>
              </li>
            ))}
          </ul>
        ) : null}
        {next ? (
          <Link href={`/progress/badges/${next.id}`} className="flex items-center gap-3 rounded-2xl bg-sunken p-3 hover:bg-sunken-hover">
            <BadgeCoin group={next.group} locked size={36} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{next.name} · {next.current} of {next.target}</span>
              <span className="block text-[13px] text-ink-faint">Your next badge</span>
            </span>
          </Link>
        ) : null}
      </section>
    </div>
  );
}

function StreakHero({ p, goal }: { p: Progress; goal: number }) {
  const { streak, week, today } = p;
  return (
    <section aria-label="Streak and this week" className="rounded-[28px] bg-inverse p-5 text-on-inverse">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-5xl leading-none font-bold tabular-nums">
          {streak.current} <Zap className="size-6 text-coral" aria-hidden />
        </p>
        {streak.status === "done" ? (
          <span className="inline-flex h-8 items-center gap-2 rounded-full bg-on-inverse/10 px-3 text-[13px]">
            <span className="size-2 rounded-full bg-ok" aria-hidden /> Written today
          </span>
        ) : streak.status === "at-risk" ? (
          <span className="inline-flex h-8 items-center rounded-full bg-on-inverse/10 px-3 text-[13px]">Write today to keep it</span>
        ) : null}
      </div>
      <p className="mt-3 text-sm text-on-inverse/60">Day streak · best {streak.longest}</p>
      <div className="my-4 h-px bg-on-inverse/10" />
      <div className="flex items-center justify-between text-[13px]">
        <span>This week</span>
        <span className="text-coral">{week.active} of {goal} days</span>
      </div>
      <ol className="mt-3 flex justify-between" aria-label="Days this week">
        {week.days.map((d) => {
          const isToday = d.date === today;
          return (
            <li key={d.date} className="flex flex-col items-center gap-1.5">
              <span
                className={cx(
                  "size-7 rounded-full",
                  d.active ? "bg-coral" : isToday ? "border-2 border-dashed border-coral" : d.future ? "bg-on-inverse/10" : "bg-coral/30",
                )}
              />
              <span className="text-[11px] text-on-inverse/60" aria-hidden>{DAY_LETTER[weekday(d.date)]}</span>
              <span className="sr-only">{formatDate(d.date, { weekday: "long" })}: {d.active ? "studied" : d.future ? "still to come" : "rest day"}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
