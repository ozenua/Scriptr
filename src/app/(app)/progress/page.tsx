import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { loadProgress } from "@/lib/progress/load";
import { earnedBadges, nextBadges } from "@/lib/progress/compute";
import { PageHeader } from "@/components/ui";
import { plural } from "@/lib/format";
import { BadgeShelf, NextBadgeList, RecentWeeks, StreakCard, WeeklyGoalCard } from "@/components/progress/progress-ui";
import { NewBadges } from "@/components/progress/new-badges";

export const metadata: Metadata = { title: "Progress" };

export default async function ProgressPage() {
  const { supabase, user } = await requireUser();
  const loaded = await loadProgress(supabase, user.id);
  if (!loaded) {
    return (
      <div className="space-y-6">
        <PageHeader title="Your progress" />
        <p className="text-muted">Progress tracking is being set up. Check back shortly.</p>
      </div>
    );
  }
  const { progress: p, prefs, fresh } = loaded;
  const earned = earnedBadges(p.badges);
  const t = p.totals;

  return (
    <div className="space-y-10">
      <PageHeader title="Your progress" description="Every day you show up counts. Badges are for consistency, not perfection." />

      <NewBadges badges={fresh} />

      <div className="grid gap-4 lg:grid-cols-2">
        <StreakCard p={p} />
        <WeeklyGoalCard p={p} goal={prefs.weeklyGoal} />
      </div>

      <section aria-labelledby="weeks-h" className="grid gap-8 lg:grid-cols-2">
        <div>
          <h2 id="weeks-h" className="mb-1 font-serif text-xl">Recent weeks</h2>
          <p className="mb-4 text-sm text-muted">Study days each week. The dashed line is your goal of {plural(prefs.weeklyGoal, "day")}.</p>
          <div className="rounded-xl border border-line bg-surface p-4">
            <RecentWeeks p={p} goal={prefs.weeklyGoal} />
          </div>
        </div>
        <div>
          <h2 className="mb-1 font-serif text-xl">Up next</h2>
          <p className="mb-4 text-sm text-muted">The badges you&apos;re closest to.</p>
          <div className="rounded-xl border border-line bg-surface p-4">
            <NextBadgeList badges={nextBadges(p.badges)} />
          </div>
        </div>
      </section>

      <section aria-labelledby="totals-h">
        <h2 id="totals-h" className="mb-4 font-serif text-xl">Milestones</h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Days you showed up", t.activeDays],
            ["Longest streak", p.streak.longest],
            ["Notes written", t.notes],
            ["Sermons", t.sermons],
            ["Scriptures linked", t.scriptures],
            ["Books explored", t.books],
          ].map(([label, n]) => (
            <div key={label as string} className="rounded-xl border border-line bg-surface p-3">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-1 font-serif text-2xl tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-muted">
          Want the day-by-day view? See your <Link href="/timeline" className="text-accent hover:underline">timeline</Link>.
        </p>
      </section>

      <section aria-labelledby="badges-h">
        <div className="mb-4 flex items-baseline gap-3">
          <h2 id="badges-h" className="font-serif text-xl">Badges</h2>
          <span className="text-sm text-muted">{earned.length} of {p.badges.length} earned</span>
        </div>
        <BadgeShelf badges={p.badges} />
      </section>
    </div>
  );
}
