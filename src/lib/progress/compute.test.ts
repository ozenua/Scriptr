import { describe, expect, it } from "vitest";
import { addDays, computeProgress, nextBadges, weekStartOf, type ProgressDay, type ProgressRef } from "./compute";
import { BOOKS } from "@/lib/scripture/books";

const day = (d: string, created = 1, kind: "sermon" | "study" = "study"): ProgressDay => ({
  day: d,
  notes_created: created,
  notes_updated: 0,
  sermons_created: kind === "sermon" ? created : 0,
  studies_created: kind === "study" ? created : 0,
});
const run = (start: string, n: number, created = 0) => Array.from({ length: n }, (_, i) => day(addDays(start, i), created));
const MON = { weeklyGoal: 3, weekStart: 1 as const };
const badge = (p: ReturnType<typeof computeProgress>, id: string) => p.badges.find((b) => b.id === id)!;

describe("dates", () => {
  it("finds the start of the week", () => {
    // 2026-12-28 is a Monday
    expect(weekStartOf("2026-12-28", 1)).toBe("2026-12-28");
    expect(weekStartOf("2027-01-03", 1)).toBe("2026-12-28"); // Sunday belongs to the week before
    expect(weekStartOf("2027-01-03", 0)).toBe("2027-01-03");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("streaks", () => {
  it("counts a streak that includes today", () => {
    const p = computeProgress(run("2026-12-24", 5), [], "2026-12-28", MON);
    expect(p.streak).toEqual({ current: 5, longest: 5, status: "done" });
  });

  it("keeps yesterday's streak alive but at risk", () => {
    const p = computeProgress(run("2026-12-23", 5), [], "2026-12-28", MON);
    expect(p.streak).toEqual({ current: 5, longest: 5, status: "at-risk" });
  });

  it("resets after a missed day, but remembers the longest", () => {
    const p = computeProgress([...run("2026-12-01", 10), ...run("2026-12-20", 2)], [], "2026-12-28", MON);
    expect(p.streak).toEqual({ current: 0, longest: 10, status: "none" });
  });

  it("ignores days after today (time zone changes)", () => {
    const p = computeProgress(run("2026-12-27", 3), [], "2026-12-28", MON);
    expect(p.streak.current).toBe(2);
    expect(p.totals.activeDays).toBe(2);
  });

  it("awards streak badges on the day they were reached, and keeps them after the streak ends", () => {
    const p = computeProgress(run("2026-11-01", 8), [], "2026-12-28", MON);
    expect(badge(p, "streak-3").earnedOn).toBe("2026-11-03");
    expect(badge(p, "streak-7").earnedOn).toBe("2026-11-07");
    expect(badge(p, "streak-14").earnedOn).toBeNull();
    expect(badge(p, "streak-14").current).toBe(0); // the 8-day streak is over
  });
});

describe("weekly goal", () => {
  it("shows this week's days and whether the goal is met", () => {
    // Mon 28 Dec and Wed 30 Dec, today is Wed
    const p = computeProgress([day("2026-12-28"), day("2026-12-30")], [], "2026-12-30", MON);
    expect(p.week.start).toBe("2026-12-28");
    expect(p.week.days.map((d) => d.active)).toEqual([true, false, true, false, false, false, false]);
    expect(p.week.days.map((d) => d.future)).toEqual([false, false, false, true, true, true, true]);
    expect(p.week.active).toBe(2);
    expect(p.week.goalMet).toBe(false);
  });

  it("counts weeks in a row meeting the goal, this week only once it's met", () => {
    const weeks = ["2026-12-07", "2026-12-14", "2026-12-21"].flatMap((w) => [day(w), day(addDays(w, 2)), day(addDays(w, 4))]);
    const p = computeProgress(weeks, [], "2026-12-29", MON);
    expect(p.week.goalMet).toBe(false);
    expect(p.goalWeeks).toBe(3);
    const met = computeProgress([...weeks, day("2026-12-28"), day("2026-12-29"), day("2026-12-30")], [], "2026-12-30", MON);
    expect(met.goalWeeks).toBe(4);
  });

  it("clamps silly goals to 1–7 days", () => {
    expect(computeProgress([day("2026-12-28")], [], "2026-12-28", { weeklyGoal: 0, weekStart: 1 }).week.goalMet).toBe(true);
    expect(computeProgress(run("2026-12-28", 7), [], "2027-01-03", { weeklyGoal: 12, weekStart: 1 }).week.goalMet).toBe(true);
  });
});

describe("consistency badges", () => {
  it("needs 3+ days a week, in consecutive weeks", () => {
    const wk = (start: string) => [day(start), day(addDays(start, 1)), day(addDays(start, 3))];
    const p = computeProgress([...wk("2026-11-30"), ...wk("2026-12-07"), ...wk("2026-12-14"), ...wk("2026-12-21")], [], "2026-12-28", MON);
    expect(badge(p, "rhythm-1").earnedOn).toBe("2026-12-03");
    expect(badge(p, "rhythm-4").earnedOn).toBe("2026-12-24");
    expect(badge(p, "rhythm-12").current).toBe(4); // last week counts while this week is under way

    const gap = computeProgress([...wk("2026-11-30"), ...wk("2026-12-14")], [], "2026-12-28", MON);
    expect(badge(gap, "rhythm-4").current).toBe(0);
  });
});

describe("writing and scripture badges", () => {
  it("counts notes, sermons and studies created", () => {
    const days = [...Array.from({ length: 10 }, (_, i) => day(addDays("2026-10-01", i * 3), 1, "sermon")), day("2026-12-01", 2, "study")];
    const p = computeProgress(days, [], "2026-12-28", MON);
    expect(badge(p, "notes-1").earnedOn).toBe("2026-10-01");
    expect(badge(p, "notes-10").earnedOn).toBe("2026-10-28");
    expect(badge(p, "sermons-10").earnedOn).toBe("2026-10-28");
    expect(badge(p, "studies-10").current).toBe(2);
    expect(p.totals).toMatchObject({ notes: 12, sermons: 10, studies: 2 });
  });

  it("tracks books and testaments", () => {
    const refs: ProgressRef[] = BOOKS.filter((b) => b.testament === "NT").map((b, i) => ({ ref_key: `${b.id}.1.1`, book: b.id, first_day: addDays("2026-12-01", i) }));
    const p = computeProgress([], refs, "2026-12-28", MON);
    expect(badge(p, "books-10").earnedOn).toBe("2026-12-10");
    expect(badge(p, "books-nt").earnedOn).toBe("2026-12-27");
    expect(badge(p, "books-ot").current).toBe(0);
    expect(badge(p, "refs-25").earnedOn).toBe("2026-12-25");
    expect(p.totals).toMatchObject({ scriptures: 27, books: 27 });
  });

  it("suggests the nearest badges to work toward", () => {
    const p = computeProgress(run("2026-12-21", 8, 1), [], "2026-12-28", MON);
    const next = nextBadges(p.badges).map((b) => b.id);
    expect(next[0]).toBe("days-10"); // 8 of 10
    expect(next).not.toContain("streak-7"); // already earned
  });

  it("has no badges for a new user", () => {
    const p = computeProgress([], [], "2026-12-28", MON);
    expect(p.badges.every((b) => b.earnedOn === null && b.current === 0)).toBe(true);
    expect(p.streak).toEqual({ current: 0, longest: 0, status: "none" });
  });
});
