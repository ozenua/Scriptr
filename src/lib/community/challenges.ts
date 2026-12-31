import { addDays } from "@/lib/progress/compute";

export type ChallengeKind = "weekly_days" | "active_days" | "notes";

export interface Challenge {
  id: string;
  group_id: string;
  title: string;
  kind: ChallengeKind;
  target: number;
  start_date: string;
  end_date: string;
  created_by: string | null;
}

export interface DayCounts {
  day: string;
  notes_created: number;
}

export interface Standing {
  userId: string;
  /** Units done: weeks met (weekly_days), days (active_days) or notes (notes). */
  done: number;
  /** Units needed to finish. */
  needed: number;
  complete: boolean;
  /** weekly_days only: days so far in the current week of the challenge. */
  thisWeek?: number;
}

export const KIND_LABEL: Record<ChallengeKind, string> = {
  weekly_days: "Days a week",
  active_days: "Days in total",
  notes: "Notes in total",
};

export function describeChallenge(c: Pick<Challenge, "kind" | "target" | "start_date" | "end_date">) {
  const weeks = challengeWeeks(c).length;
  if (c.kind === "weekly_days") return `Study ${c.target} ${c.target === 1 ? "day" : "days"} a week for ${weeks} ${weeks === 1 ? "week" : "weeks"}`;
  if (c.kind === "active_days") return `Show up on ${c.target} ${c.target === 1 ? "day" : "days"}`;
  return `Write ${c.target} ${c.target === 1 ? "note" : "notes"}`;
}

/** The challenge's weeks: 7-day blocks counted from its start date (the last may be shorter). */
export function challengeWeeks(c: Pick<Challenge, "start_date" | "end_date">) {
  const out: { start: string; end: string }[] = [];
  for (let s = c.start_date; s <= c.end_date; s = addDays(s, 7)) {
    const e = addDays(s, 6);
    out.push({ start: s, end: e < c.end_date ? e : c.end_date });
  }
  return out;
}

export function challengeStatus(c: Pick<Challenge, "start_date" | "end_date">, today: string) {
  if (today < c.start_date) return "upcoming" as const;
  if (today > c.end_date) return "finished" as const;
  return "active" as const;
}

/** Score one person's activity against a challenge. Only days inside the challenge count. */
export function scoreChallenge(c: Challenge, userId: string, days: DayCounts[], today: string): Standing {
  const inRange = days.filter((d) => d.day >= c.start_date && d.day <= c.end_date && d.day <= today);
  if (c.kind === "active_days") {
    const done = new Set(inRange.map((d) => d.day)).size;
    return { userId, done: Math.min(done, c.target), needed: c.target, complete: done >= c.target };
  }
  if (c.kind === "notes") {
    const done = inRange.reduce((s, d) => s + d.notes_created, 0);
    return { userId, done: Math.min(done, c.target), needed: c.target, complete: done >= c.target };
  }
  // weekly_days: a week counts once it has `target` active days. A short final week
  // needs only as many days as it has.
  const weeks = challengeWeeks(c);
  const active = new Set(inRange.map((d) => d.day));
  let done = 0;
  let thisWeek: number | undefined;
  for (const w of weeks) {
    let n = 0;
    for (let d = w.start; d <= w.end; d = addDays(d, 1)) if (active.has(d)) n++;
    const len = Math.round((Date.parse(w.end) - Date.parse(w.start)) / 864e5) + 1;
    if (n >= Math.min(c.target, len)) done++;
    if (today >= w.start && today <= w.end) thisWeek = n;
  }
  return { userId, done, needed: weeks.length, complete: done >= weeks.length, thisWeek };
}

/** Everyone's standing, furthest along first; ties keep the given order. */
/**
 * How far the group is, together: the average of each member's share of the goal.
 * Nobody is ranked, so this is the only number that combines people.
 */
export function groupShare(standings: Standing[]) {
  if (!standings.length) return 0;
  const sum = standings.reduce((t, s) => t + Math.min(1, s.needed ? s.done / s.needed : 0), 0);
  return Math.round((sum / standings.length) * 100);
}
