import Link from "next/link";
import { ArrowRight, BookOpen, CalendarCheck, Feather, Flame, Lock } from "lucide-react";
import { cx } from "@/components/ui";
import { formatDate, plural } from "@/lib/format";
import { BADGE_GROUPS, type Badge, type BadgeGroup, type Progress, type WeekSummary } from "@/lib/progress/compute";

const GROUP_ICON: Record<BadgeGroup, typeof Flame> = {
  "showing-up": Flame,
  consistency: CalendarCheck,
  writing: Feather,
  scripture: BookOpen,
};

const DOW = ["S", "M", "T", "W", "T", "F", "S"];
const DOW_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dow = (date: string) => new Date(date + "T00:00:00Z").getUTCDay();

export function streakMessage(p: Progress) {
  const { current, status } = p.streak;
  if (status === "done") return current === 1 ? "You showed up today. Come back tomorrow to start a streak." : "You've shown up today. See you tomorrow.";
  if (status === "at-risk") return "Write or study today to keep your streak going.";
  return p.streak.longest ? "Start a new streak today." : "Write a note today to start your first streak.";
}

/** Medallion for a badge: gold when earned, outlined with progress while locked. */
export function BadgeMedal({ badge, size = 56 }: { badge: Badge; size?: number }) {
  const Icon = GROUP_ICON[badge.group];
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  const pct = badge.earnedOn ? 1 : badge.current / badge.target;
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={3} className="stroke-[var(--heat-0)]" />
        {pct > 0 ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray={`${c * pct} ${c}`}
            className={badge.earnedOn ? "stroke-[var(--heat-3)]" : "stroke-[var(--heat-2)]"}
          />
        ) : null}
      </svg>
      <span
        className={cx(
          "grid place-items-center rounded-full",
          badge.earnedOn ? "bg-[var(--heat-1)] text-[var(--heat-4)]" : "bg-surface-2 text-muted",
        )}
        style={{ width: size - 14, height: size - 14 }}
      >
        {badge.earnedOn ? <Icon className="size-[45%]" /> : <Lock className="size-[34%]" />}
      </span>
    </span>
  );
}

export function StreakCard({ p, compact = false }: { p: Progress; compact?: boolean }) {
  const { current, longest, status } = p.streak;
  return (
    <div className="flex items-center gap-4 rounded-xl border border-line bg-surface p-4">
      <span
        className={cx(
          "grid size-12 shrink-0 place-items-center rounded-full",
          status === "done" ? "bg-[var(--heat-1)] text-[var(--heat-4)]" : status === "at-risk" ? "bg-accent-soft text-accent" : "bg-surface-2 text-muted",
        )}
        aria-hidden
      >
        <Flame className="size-6" />
      </span>
      <div className="min-w-0">
        <p className="font-serif text-2xl leading-tight tabular-nums">
          {current} <span className="text-base text-ink-2">day{current === 1 ? "" : "s"} in a row</span>
        </p>
        <p className="text-sm text-muted">
          {compact ? null : <>{streakMessage(p)} </>}
          {longest > current ? <span className="whitespace-nowrap">Best: {plural(longest, "day")}.</span> : null}
          {compact && longest <= current ? <span>{status === "at-risk" ? "Study today to keep it." : status === "done" ? "Done for today." : "Start one today."}</span> : null}
        </p>
      </div>
    </div>
  );
}

function WeekDots({ week }: { week: WeekSummary }) {
  return (
    <ol className="flex gap-1.5" aria-label="Days this week">
      {week.days.map((d) => (
        <li key={d.date} className="flex flex-col items-center gap-1">
          <span
            className={cx(
              "grid size-7 place-items-center rounded-full text-xs font-medium",
              d.active ? "bg-[var(--heat-3)] text-accent-ink" : d.future ? "border border-dashed border-line-strong text-muted" : "bg-surface-2 text-muted",
            )}
            title={`${DOW_LONG[dow(d.date)]}${d.active ? ": studied" : d.future ? "" : ": no study"}`}
          >
            {DOW[dow(d.date)]}
          </span>
          <span className="sr-only">{DOW_LONG[dow(d.date)]} {d.active ? "studied" : d.future ? "still to come" : "no study"}</span>
        </li>
      ))}
    </ol>
  );
}

export function WeeklyGoalCard({ p, goal }: { p: Progress; goal: number }) {
  const { week } = p;
  const left = Math.max(0, goal - week.active);
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="font-medium">
          This week: <span className="tabular-nums">{week.active}</span> of {plural(goal, "day")}
        </p>
        <Link href="/settings#progress" className="text-xs text-muted hover:text-ink">Change goal</Link>
      </div>
      <WeekDots week={week} />
      <p className="mt-3 text-sm text-muted">
        {week.goalMet
          ? p.goalWeeks > 1
            ? `Goal reached — ${p.goalWeeks} weeks in a row.`
            : "Goal reached this week. Well done."
          : `${plural(left, "more day")} to reach your goal.${p.goalWeeks ? ` You've met it ${plural(p.goalWeeks, "week")} running.` : ""}`}
      </p>
    </div>
  );
}

export function RecentWeeks({ p, goal }: { p: Progress; goal: number }) {
  return (
    <div className="flex items-end gap-2" role="img" aria-label={`Study days per week for the last ${p.recentWeeks.length} weeks, against a goal of ${goal}`}>
      {p.recentWeeks.map((w) => (
        <div key={w.start} className="flex flex-1 flex-col items-center gap-1">
          <div className="relative flex h-20 w-full max-w-8 items-end overflow-hidden rounded-md bg-surface-2">
            <div
              className={cx("w-full rounded-md", w.goalMet ? "bg-[var(--heat-3)]" : "bg-[var(--heat-1)]")}
              style={{ height: `${(w.active / 7) * 100}%` }}
            />
            <div className="absolute inset-x-0 border-t border-dashed border-ink-2/50" style={{ bottom: `${(goal / 7) * 100}%` }} />
          </div>
          <span className="text-[11px] text-muted tabular-nums">{formatDate(w.start, { day: "numeric", month: "short" })}</span>
        </div>
      ))}
    </div>
  );
}

export function NextBadgeList({ badges }: { badges: Badge[] }) {
  if (!badges.length) return <p className="text-sm text-muted">You&apos;ve earned every badge. Remarkable.</p>;
  return (
    <ul className="space-y-3">
      {badges.map((b) => (
        <li key={b.id} className="flex items-center gap-3">
          <BadgeMedal badge={b} size={44} />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{b.name}</p>
            <p className="text-sm text-muted">{b.description}</p>
          </div>
          <span className="text-sm text-ink-2 tabular-nums">
            {b.current}/{b.target}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function BadgeShelf({ badges }: { badges: Badge[] }) {
  return (
    <div className="space-y-8">
      {BADGE_GROUPS.map((g) => {
        const list = badges.filter((b) => b.group === g.id);
        const n = list.filter((b) => b.earnedOn).length;
        return (
          <section key={g.id} aria-labelledby={`bg-${g.id}`}>
            <div className="mb-3 flex items-baseline gap-3">
              <h3 id={`bg-${g.id}`} className="font-serif text-lg">{g.label}</h3>
              <span className="text-sm text-muted">{n} of {list.length} · {g.blurb}</span>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {list.map((b) => (
                <li
                  key={b.id}
                  className={cx("flex flex-col items-center rounded-xl border p-3 text-center", b.earnedOn ? "border-[var(--heat-2)]/60 bg-surface" : "border-line bg-surface/60")}
                >
                  <BadgeMedal badge={b} />
                  <p className={cx("mt-2 text-sm font-medium", !b.earnedOn && "text-ink-2")}>{b.name}</p>
                  <p className="mt-0.5 text-xs text-muted">{b.description}</p>
                  <p className="mt-1.5 text-xs tabular-nums text-muted">
                    {b.earnedOn ? <>Earned {formatDate(b.earnedOn, { day: "numeric", month: "short", year: "numeric" })}</> : `${b.current} / ${b.target}`}
                  </p>
                  <span className="sr-only">{b.earnedOn ? "Earned" : "Not earned yet"}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Compact card for the home page. */
export function ProgressSummary({ p, goal, earned }: { p: Progress; goal: number; earned: number }) {
  return (
    <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
      <StreakCard p={p} compact />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
        <div>
          <p className="font-medium">This week: <span className="tabular-nums">{p.week.active}</span> of {goal}</p>
          <p className="text-sm text-muted">{p.week.goalMet ? "Weekly goal reached." : `${plural(goal - p.week.active, "more day")} to go.`}</p>
        </div>
        <WeekDots week={p.week} />
      </div>
      <Link href="/progress" className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 hover:bg-surface-2/50 md:flex-col md:items-start md:justify-center">
        <span>
          <span className="font-serif text-2xl tabular-nums">{earned}</span> <span className="text-sm text-ink-2">{earned === 1 ? "badge" : "badges"}</span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm text-accent">Your progress <ArrowRight className="size-3.5" aria-hidden /></span>
      </Link>
    </div>
  );
}
