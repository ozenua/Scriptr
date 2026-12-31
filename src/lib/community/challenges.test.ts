import { describe, expect, it } from "vitest";
import { challengeStatus, challengeWeeks, describeChallenge, groupShare, scoreChallenge, type Challenge } from "./challenges";

const base: Omit<Challenge, "kind" | "target"> = { id: "c", group_id: "g", title: "T", start_date: "2026-12-07", end_date: "2027-01-03", created_by: null };
const d = (day: string, notes = 0) => ({ day, notes_created: notes });

describe("challenges", () => {
  it("splits into weeks from the start date", () => {
    expect(challengeWeeks(base)).toEqual([
      { start: "2026-12-07", end: "2026-12-13" },
      { start: "2026-12-14", end: "2026-12-20" },
      { start: "2026-12-21", end: "2026-12-27" },
      { start: "2026-12-28", end: "2027-01-03" },
    ]);
    expect(describeChallenge({ ...base, kind: "weekly_days", target: 5 })).toBe("Study 5 days a week for 4 weeks");
  });

  it("scores days a week, with this week's count", () => {
    const c: Challenge = { ...base, kind: "weekly_days", target: 3 };
    const days = [d("2026-12-07"), d("2026-12-08"), d("2026-12-09"), d("2026-12-14"), d("2026-12-28"), d("2026-12-29")];
    expect(scoreChallenge(c, "u", days, "2026-12-29")).toEqual({ userId: "u", done: 1, needed: 4, complete: false, thisWeek: 2 });
  });

  it("lets a short last week count with fewer days", () => {
    const c: Challenge = { ...base, end_date: "2026-12-15", kind: "weekly_days", target: 5 };
    const days = ["07", "08", "09", "10", "11", "14", "15"].map((x) => d(`2026-12-${x}`));
    expect(scoreChallenge(c, "u", days, "2026-12-20")).toMatchObject({ done: 2, needed: 2, complete: true });
  });

  it("only counts days inside the challenge and up to today", () => {
    const c: Challenge = { ...base, kind: "active_days", target: 3 };
    const days = [d("2026-12-01"), d("2026-12-07"), d("2026-12-20"), d("2027-01-10")];
    expect(scoreChallenge(c, "u", days, "2026-12-28")).toMatchObject({ done: 2, needed: 3, complete: false });
  });

  it("counts notes written", () => {
    const c: Challenge = { ...base, kind: "notes", target: 5 };
    expect(scoreChallenge(c, "u", [d("2026-12-08", 2), d("2026-12-09", 4)], "2026-12-28")).toMatchObject({ done: 5, complete: true });
  });

  it("knows when it's running and averages the group without ranking", () => {
    expect(challengeStatus(base, "2026-12-01")).toBe("upcoming");
    expect(challengeStatus(base, "2026-12-10")).toBe("active");
    expect(challengeStatus(base, "2027-01-04")).toBe("finished");
    expect(
      groupShare([
        { userId: "a", done: 1, needed: 4, complete: false },
        { userId: "b", done: 5, needed: 4, complete: true },
        { userId: "c", done: 3, needed: 4, complete: false },
      ]),
    ).toBe(67);
    expect(groupShare([])).toBe(0);
  });
});
