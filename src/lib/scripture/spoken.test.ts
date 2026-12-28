import { describe, expect, it } from "vitest";
import { normalizeSpokenRefs } from "./spoken";
import { findScriptureRefs, formatRef, uniqueRefs } from "./parse";

const found = (t: string) => uniqueRefs(findScriptureRefs(normalizeSpokenRefs(t))).map((r) => formatRef(r.ref));

describe("spoken references in transcripts", () => {
  it("handles chapter and verse ranges", () => {
    expect(normalizeSpokenRefs("Romans chapter 8, verses 1 to 4.")).toBe("Romans 8:1-4.");
    expect(found("Today we are reading from Romans chapter 8, verses 1 to 4.")).toEqual(["Romans 8:1–4"]);
  });
  it("handles single verses and bare chapters", () => {
    expect(found("Turn to John chapter 3 verse 16, then Psalm chapter 23 and 1 Corinthians 13 verses 4 through 7.")).toEqual([
      "John 3:16", "Psalm 23", "1 Corinthians 13:4–7",
    ]);
  });
  it("leaves written references alone", () => {
    expect(normalizeSpokenRefs("John 3:16 and Psalm 23")).toBe("John 3:16 and Psalm 23");
  });
});
