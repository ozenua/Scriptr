import { describe, expect, it } from "vitest";
import { computeProgress } from "./compute";
import { familyOf, ladderFor, whatCounts } from "./badge-info";

describe("badge ladders", () => {
  const p = computeProgress([], [], "2026-12-31", { weeklyGoal: 3, weekStart: 1 });

  it("groups tiers by id prefix", () => {
    expect(familyOf("streak-30")).toBe("streak");
    expect(familyOf("books-nt")).toBe("books");
  });

  it("orders a ladder by target", () => {
    expect(ladderFor(p.badges, "streak-30").map((b) => b.target)).toEqual([3, 7, 14, 30, 100, 365]);
    expect(ladderFor(p.badges, "books-all").map((b) => b.id)).toEqual(["books-10", "books-nt", "books-33", "books-ot", "books-all"]);
  });

  it("covers all 33 badges with a ladder and three plain lines", () => {
    expect(p.badges).toHaveLength(33);
    for (const b of p.badges) {
      expect(ladderFor(p.badges, b.id).some((x) => x.id === b.id)).toBe(true);
      expect(whatCounts(b.id)).toHaveLength(3);
    }
  });
});
