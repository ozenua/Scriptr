import { BOOKS } from "@/lib/scripture/books";

/** One day the user showed up, from progress_days. Dates are the user's local "YYYY-MM-DD". */
export interface ProgressDay {
  day: string;
  notes_created: number;
  notes_updated: number;
  sermons_created: number;
  studies_created: number;
}

/** A scripture first linked on first_day, from progress_refs. */
export interface ProgressRef {
  ref_key: string;
  book: string;
  first_day: string;
}

export interface ProgressSettings {
  /** Days a week the user aims to study, 1–7. */
  weeklyGoal: number;
  /** 0 = Sunday, 1 = Monday. */
  weekStart: 0 | 1;
}

export type BadgeGroup = "showing-up" | "consistency" | "writing" | "scripture";

export interface Badge {
  id: string;
  group: BadgeGroup;
  name: string;
  description: string;
  /** What the badge needs, and how far along the user is. */
  target: number;
  current: number;
  /** Local date it was earned, or null while locked. */
  earnedOn: string | null;
}

export interface WeekSummary {
  start: string;
  days: { date: string; active: boolean; future: boolean }[];
  active: number;
  goalMet: boolean;
}

export interface Progress {
  today: string;
  streak: {
    current: number;
    longest: number;
    /** done: showed up today. at-risk: showed up yesterday, not yet today. none: no streak running. */
    status: "done" | "at-risk" | "none";
  };
  week: WeekSummary;
  /** Recent weeks, oldest first, including this week. */
  recentWeeks: WeekSummary[];
  /** Weeks in a row meeting the weekly goal (this week counts once it's met). */
  goalWeeks: number;
  totals: { activeDays: number; notes: number; sermons: number; studies: number; scriptures: number; books: number };
  badges: Badge[];
}

export const RHYTHM_DAYS = 3; // a "rhythm week" for consistency badges: 3+ active days

// ---------------------------------------------------------------------------
// Dates ("YYYY-MM-DD", UTC arithmetic so time zones and DST don't shift days)
// ---------------------------------------------------------------------------
const toDate = (s: string) => new Date(s + "T00:00:00Z");
const iso = (d: Date) => d.toISOString().slice(0, 10);
export function addDays(s: string, n: number) {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
export function weekStartOf(s: string, weekStart: 0 | 1) {
  const dow = toDate(s).getUTCDay();
  return addDays(s, -((dow - weekStart + 7) % 7));
}

// ---------------------------------------------------------------------------
// Badge catalogue
// ---------------------------------------------------------------------------
type Def = { id: string; group: BadgeGroup; name: string; description: string; target: number };

const STREAKS: [number, string][] = [
  [3, "Kindled"], [7, "Seven days"], [14, "Fortnight faithful"], [30, "Rooted"], [100, "Steadfast"], [365, "A year of devotion"],
];
const ACTIVE_DAYS: [number, string][] = [[10, "Showing up"], [50, "Regular"], [100, "Devoted"], [365, "Lifelong learner"]];
const RHYTHM_WEEKS: [number, string][] = [
  [1, "Good rhythm"], [4, "Steady month"], [12, "Faithful season"], [26, "Half-year habit"], [52, "Year-round"],
];
const NOTES: [number, string][] = [[1, "First step"], [10, "Ten notes"], [50, "Fifty notes"], [100, "A hundred notes"], [250, "Scribe"], [500, "Chronicler"]];
const SERMONS: [number, string][] = [[10, "Attentive listener"], [50, "Faithful hearer"]];
const STUDIES: [number, string][] = [[10, "Diligent student"], [50, "Workman approved"]];
const REFS: [number, string][] = [[25, "Treasure seeker"], [100, "Well read"], [250, "Deep roots"]];
const BOOK_COUNTS: [number, string][] = [[10, "Explorer"], [33, "Wide reader"]];

const NT = new Set(BOOKS.filter((b) => b.testament === "NT").map((b) => b.id));
const OT = new Set(BOOKS.filter((b) => b.testament === "OT").map((b) => b.id));

export const BADGE_DEFS: Def[] = [
  ...STREAKS.map(([n, name]) => ({ id: `streak-${n}`, group: "showing-up" as const, name, description: `Study ${n} days in a row`, target: n })),
  ...ACTIVE_DAYS.map(([n, name]) => ({ id: `days-${n}`, group: "showing-up" as const, name, description: `Show up on ${n} different days`, target: n })),
  ...RHYTHM_WEEKS.map(([n, name]) => ({
    id: `rhythm-${n}`,
    group: "consistency" as const,
    name,
    description: n === 1 ? `Study ${RHYTHM_DAYS} days in one week` : `Study ${RHYTHM_DAYS}+ days a week, ${n} weeks in a row`,
    target: n,
  })),
  ...NOTES.map(([n, name]) => ({ id: `notes-${n}`, group: "writing" as const, name, description: n === 1 ? "Write your first note" : `Write ${n} notes`, target: n })),
  ...SERMONS.map(([n, name]) => ({ id: `sermons-${n}`, group: "writing" as const, name, description: `Take notes on ${n} sermons`, target: n })),
  ...STUDIES.map(([n, name]) => ({ id: `studies-${n}`, group: "writing" as const, name, description: `Write ${n} Bible studies`, target: n })),
  ...REFS.map(([n, name]) => ({ id: `refs-${n}`, group: "scripture" as const, name, description: `Link ${n} different scriptures`, target: n })),
  ...BOOK_COUNTS.map(([n, name]) => ({ id: `books-${n}`, group: "scripture" as const, name, description: `Study passages from ${n} books`, target: n })),
  { id: "books-nt", group: "scripture", name: "New Testament journey", description: "Study passages from all 27 New Testament books", target: NT.size },
  { id: "books-ot", group: "scripture", name: "Old Testament journey", description: "Study passages from all 39 Old Testament books", target: OT.size },
  { id: "books-all", group: "scripture", name: "The whole counsel", description: "Study passages from all 66 books", target: BOOKS.length },
];

export const BADGE_GROUPS: { id: BadgeGroup; label: string; blurb: string }[] = [
  { id: "showing-up", label: "Showing up", blurb: "For coming back, day after day." },
  { id: "consistency", label: "Consistency", blurb: `For a steady rhythm: ${RHYTHM_DAYS} or more study days a week.` },
  { id: "writing", label: "Writing", blurb: "For the notes you've written." },
  { id: "scripture", label: "Scripture", blurb: "For exploring more of the Bible." },
];

// ---------------------------------------------------------------------------
// Compute
// ---------------------------------------------------------------------------
export function computeProgress(
  daysIn: ProgressDay[],
  refsIn: ProgressRef[],
  today: string,
  settings: ProgressSettings,
  recentWeekCount = 8,
): Progress {
  const g = Number(settings.weeklyGoal);
  const goal = Number.isFinite(g) ? Math.min(7, Math.max(1, Math.round(g))) : 3;
  const ws = settings.weekStart === 0 ? 0 : 1;
  const days = daysIn.filter((d) => d.day <= today).sort((a, b) => (a.day < b.day ? -1 : 1));
  const active = new Set(days.map((d) => d.day));

  const earned = new Map<string, string>(); // badge id -> date
  const value = new Map<string, number>(); // badge id -> progress
  const reach = (prefix: string, defs: [number, string][], n: number, day: string) => {
    for (const [t] of defs) if (n >= t && !earned.has(`${prefix}-${t}`)) earned.set(`${prefix}-${t}`, day);
  };

  // Streaks, totals and per-week counts in one pass.
  let run = 0;
  let longest = 0;
  let prev: string | null = null;
  let notes = 0, sermons = 0, studies = 0;
  const weekCounts = new Map<string, { n: number; thirdDay?: string }>();
  days.forEach((d, i) => {
    run = prev && addDays(prev, 1) === d.day ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d.day;
    notes += d.notes_created;
    sermons += d.sermons_created;
    studies += d.studies_created;
    reach("streak", STREAKS, run, d.day);
    reach("days", ACTIVE_DAYS, i + 1, d.day);
    reach("notes", NOTES, notes, d.day);
    reach("sermons", SERMONS, sermons, d.day);
    reach("studies", STUDIES, studies, d.day);
    const wk = weekStartOf(d.day, ws);
    const w = weekCounts.get(wk) ?? { n: 0 };
    w.n++;
    if (w.n === RHYTHM_DAYS) w.thirdDay = d.day;
    weekCounts.set(wk, w);
  });

  // Rhythm weeks: consecutive weeks with RHYTHM_DAYS+ active days.
  let rhythmRun = 0;
  let bestRhythm = 0;
  let prevWeek: string | null = null;
  for (const wk of [...weekCounts.keys()].sort()) {
    const w = weekCounts.get(wk)!;
    if (!w.thirdDay) continue;
    rhythmRun = prevWeek && addDays(prevWeek, 7) === wk ? rhythmRun + 1 : 1;
    prevWeek = wk;
    bestRhythm = Math.max(bestRhythm, rhythmRun);
    reach("rhythm", RHYTHM_WEEKS, rhythmRun, w.thirdDay);
  }
  // A rhythm run is still "current" if it ended last week or this week.
  const thisWeek = weekStartOf(today, ws);
  const rhythmNow = prevWeek && (prevWeek === thisWeek || addDays(prevWeek, 7) === thisWeek) ? rhythmRun : 0;

  // Scripture: distinct refs and books, in the order they were first seen.
  const refs = refsIn.filter((r) => r.first_day <= today).sort((a, b) => (a.first_day < b.first_day ? -1 : a.first_day > b.first_day ? 1 : 0));
  const seenBooks = new Set<string>();
  let nt = 0, ot = 0;
  refs.forEach((r, i) => {
    reach("refs", REFS, i + 1, r.first_day);
    if (!seenBooks.has(r.book)) {
      seenBooks.add(r.book);
      if (NT.has(r.book)) nt++;
      if (OT.has(r.book)) ot++;
      reach("books", BOOK_COUNTS, seenBooks.size, r.first_day);
      if (nt === NT.size && !earned.has("books-nt")) earned.set("books-nt", r.first_day);
      if (ot === OT.size && !earned.has("books-ot")) earned.set("books-ot", r.first_day);
      if (seenBooks.size === BOOKS.length && !earned.has("books-all")) earned.set("books-all", r.first_day);
    }
  });

  // Current streak: alive if the user showed up today or yesterday.
  const status: Progress["streak"]["status"] = active.has(today) ? "done" : active.has(addDays(today, -1)) ? "at-risk" : "none";
  let current = 0;
  if (status !== "none") {
    for (let d = status === "done" ? today : addDays(today, -1); active.has(d); d = addDays(d, -1)) current++;
  }

  // Weeks for the goal view.
  const summarize = (start: string): WeekSummary => {
    const list = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      return { date, active: active.has(date), future: date > today };
    });
    const n = list.filter((x) => x.active).length;
    return { start, days: list, active: n, goalMet: n >= goal };
  };
  const recentWeeks = Array.from({ length: recentWeekCount }, (_, i) => summarize(addDays(thisWeek, -7 * (recentWeekCount - 1 - i))));
  const week = recentWeeks[recentWeeks.length - 1];
  let goalWeeks = week.goalMet ? 1 : 0;
  for (let wk = addDays(thisWeek, -7); summarize(wk).goalMet; wk = addDays(wk, -7)) goalWeeks++;

  // Progress values for locked badges.
  for (const [t] of STREAKS) value.set(`streak-${t}`, Math.max(current, 0));
  for (const [t] of ACTIVE_DAYS) value.set(`days-${t}`, days.length);
  for (const [t] of RHYTHM_WEEKS) value.set(`rhythm-${t}`, rhythmNow);
  for (const [t] of NOTES) value.set(`notes-${t}`, notes);
  for (const [t] of SERMONS) value.set(`sermons-${t}`, sermons);
  for (const [t] of STUDIES) value.set(`studies-${t}`, studies);
  for (const [t] of REFS) value.set(`refs-${t}`, refs.length);
  for (const [t] of BOOK_COUNTS) value.set(`books-${t}`, seenBooks.size);
  value.set("books-nt", nt);
  value.set("books-ot", ot);
  value.set("books-all", seenBooks.size);

  const badges: Badge[] = BADGE_DEFS.map((d) => {
    const on = earned.get(d.id) ?? null;
    return { ...d, earnedOn: on, current: on ? d.target : Math.min(d.target, value.get(d.id) ?? 0) };
  });

  return {
    today,
    streak: { current, longest, status },
    week,
    recentWeeks,
    goalWeeks,
    totals: { activeDays: days.length, notes, sermons, studies, scriptures: refs.length, books: seenBooks.size },
    badges,
  };
}

/** Closest locked badges, most nearly finished first. */
export function nextBadges(badges: Badge[], n = 3) {
  return badges
    .filter((b) => !b.earnedOn)
    .map((b) => ({ b, ratio: b.current / b.target }))
    .sort((x, y) => y.ratio - x.ratio || x.b.target - y.b.target)
    .slice(0, n)
    .map((x) => x.b);
}

export function earnedBadges(badges: Badge[]) {
  return badges.filter((b) => b.earnedOn).sort((a, b) => (a.earnedOn! < b.earnedOn! ? 1 : -1));
}
