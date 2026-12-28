import { describe, expect, it } from "vitest";
import { findScriptureRefs, formatRef, parseRefKey, parseSingleRef, refKey, uniqueRefs } from "./parse";

const keys = (s: string) => findScriptureRefs(s).map((m) => refKey(m.ref));
const texts = (s: string) => findScriptureRefs(s).map((m) => m.text);

describe("findScriptureRefs — PRD formats", () => {
  it.each([
    ["Genesis 1:1", "GEN.1.1"],
    ["John 3:16", "JHN.3.16"],
    ["Romans 8:1–4", "ROM.8.1-ROM.8.4"],
    ["1 Corinthians 13:4–7", "1CO.13.4-1CO.13.7"],
    ["Psalm 23", "PSA.23"],
    ["Matthew 5:3–12", "MAT.5.3-MAT.5.12"],
    ["1 John 4:8", "1JN.4.8"],
  ])("%s", (input, key) => {
    expect(keys(`Today we read ${input} together.`)).toEqual([key]);
  });
});

describe("book name variants", () => {
  it("abbreviations with and without periods", () => {
    expect(keys("Rom 8:28 and Rom. 12:2, also Gen 1:1, Ex 3:14, Mt 6:33, Jn 1:1, Heb 11:1")).toEqual([
      "ROM.8.28", "ROM.12.2", "GEN.1.1", "EXO.3.14", "MAT.6.33", "JHN.1.1", "HEB.11.1",
    ]);
  });
  it("numbered prefixes in several styles", () => {
    expect(keys("I Cor 13:4, 2 Tim 3:16, First Peter 5:7, 1st John 1:9, II Kings 2:11, 3 John 1:2, 1Sam 17:45")).toEqual([
      "1CO.13.4", "2TI.3.16", "1PE.5.7", "1JN.1.9", "2KI.2.11", "3JN.1.2", "1SA.17.45",
    ]);
  });
  it("multi-word names", () => {
    expect(keys("Song of Solomon 2:4 and Song of Songs 8:6")).toEqual(["SNG.2.4", "SNG.8.6"]);
  });
  it("does not read Isa as I + Sa(muel)", () => {
    expect(keys("Isa 53:5")).toEqual(["ISA.53.5"]);
  });
  it("prefers 1 John over John", () => {
    const m = findScriptureRefs("see 1 John 4:8");
    expect(m).toHaveLength(1);
    expect(m[0].text).toBe("1 John 4:8");
  });
  it("lower-case verse references are still found", () => {
    expect(keys("john 3:16")).toEqual(["JHN.3.16"]);
  });
  it("UK style dot separator", () => {
    expect(keys("John 3.16")).toEqual(["JHN.3.16"]);
  });
});

describe("ranges and lists", () => {
  it("cross-chapter range", () => {
    expect(keys("John 3:16-4:2")).toEqual(["JHN.3.16-JHN.4.2"]);
  });
  it("chapter range", () => {
    expect(keys("Genesis 1-3")).toEqual(["GEN.1-GEN.3"]);
  });
  it("comma list of verses in same chapter", () => {
    expect(keys("Romans 8:1-4, 28")).toEqual(["ROM.8.1-ROM.8.4", "ROM.8.28"]);
    expect(texts("Romans 8:1-4, 28")).toEqual(["Romans 8:1-4", "28"]);
  });
  it("list items followed by a conjunction", () => {
    expect(keys("Read Romans 8:1-4, 28 and Psalm 23.")).toEqual(["ROM.8.1-ROM.8.4", "ROM.8.28", "PSA.23"]);
  });
  it("semicolon list of chapter:verse in same book", () => {
    expect(keys("Psalm 23:1; 24:1-2")).toEqual(["PSA.23.1", "PSA.24.1-PSA.24.2"]);
  });
  it("list stops at another book", () => {
    expect(keys("Romans 8:28; John 3:16")).toEqual(["ROM.8.28", "JHN.3.16"]);
  });
  it("list does not swallow prose numbers", () => {
    expect(keys("Acts 2:41, 3000 people were added")).toEqual(["ACT.2.41"]);
    expect(keys("Acts 2:41, 30 people")).toEqual(["ACT.2.41"]);
  });
  it("multiple references in one note", () => {
    expect(keys("Faith (Heb 11:1) comes by hearing (Romans 10:17). Read Psalm 23 too.")).toEqual([
      "HEB.11.1", "ROM.10.17", "PSA.23",
    ]);
  });
});

describe("single-chapter books", () => {
  it("Jude 3 means verse 3", () => {
    expect(keys("Jude 3")).toEqual(["JUD.1.3"]);
    expect(keys("Philemon 4-7")).toEqual(["PHM.1.4-PHM.1.7"]);
  });
  it("Jude 1 is the whole book", () => {
    expect(keys("Jude 1")).toEqual(["JUD.1"]);
  });
});

describe("rejections (PRD 8.9)", () => {
  it("invalid book names", () => {
    expect(keys("Hezekiah 3:16 and Opinions 4:2")).toEqual([]);
  });
  it("numbers that are not references", () => {
    expect(keys("Service starts at 10:30 and lasts 2 hours. Room 3:16.")).toEqual([]);
  });
  it("chapter out of range", () => {
    expect(keys("Psalm 151 and Genesis 51:1 and Jude 2:1")).toEqual([]);
  });
  it("backwards range", () => {
    expect(keys("Romans 8:4-1")).toEqual([]);
  });
  it("chapter-only refs need a capitalised book", () => {
    expect(keys("I lost my job 3 days ago and will mark 5 essays")).toEqual([]);
    expect(keys("Job 3 is a lament")).toEqual(["JOB.3"]);
  });
  it("embedded in words", () => {
    expect(keys("Bookmark 5:3 and lookout 3:16")).toEqual([]);
  });
  it("matches never overlap", () => {
    const m = findScriptureRefs("1 John 4:8 John 4:8");
    expect(m.map((x) => x.text)).toEqual(["1 John 4:8", "John 4:8"]);
    expect(m[0].end).toBeLessThanOrEqual(m[1].start);
  });
});

describe("offsets", () => {
  it("start/end point at the reference text", () => {
    const s = "Read Romans 8:28 today";
    const [m] = findScriptureRefs(s);
    expect(s.slice(m.start, m.end)).toBe("Romans 8:28");
  });
});

describe("helpers", () => {
  it("refKey <-> parseRefKey round-trip", () => {
    for (const k of ["JHN.3.16", "ROM.8.1-ROM.8.4", "PSA.23", "GEN.1-GEN.3", "JHN.3.16-JHN.4.2"]) {
      expect(refKey(parseRefKey(k)!)).toBe(k);
    }
    expect(parseRefKey("XYZ.1.1")).toBeNull();
    expect(parseRefKey("PSA.151")).toBeNull();
  });
  it("formatRef", () => {
    expect(formatRef(parseRefKey("PSA.23")!)).toBe("Psalm 23");
    expect(formatRef(parseRefKey("PSA.23-PSA.24")!)).toBe("Psalms 23\u201324");
    expect(formatRef(parseRefKey("1CO.13.4-1CO.13.7")!)).toBe("1 Corinthians 13:4\u20137");
    expect(formatRef(parseRefKey("JHN.3.16-JHN.4.2")!)).toBe("John 3:16\u20134:2");
  });
  it("uniqueRefs dedupes repeated passages", () => {
    const u = uniqueRefs(findScriptureRefs("John 3:16 ... John 3:16 ... Jn 3:16"));
    expect(u).toHaveLength(1);
  });
  it("parseSingleRef accepts lower-case chapter-only input", () => {
    expect(refKey(parseSingleRef("psalm 23")!)).toBe("PSA.23");
    expect(refKey(parseSingleRef("1 cor 13")!)).toBe("1CO.13");
    expect(parseSingleRef("hello")).toBeNull();
  });
});

describe("different writing styles", () => {
  const keys = (t: string) => findScriptureRefs(t).map((m) => refKey(m.ref));

  it.each([
    "Romans 3:23", "Rom 3:23", "Rom. 3:23", "Rom3:23", "Romans 3.23", "Romans 3 : 23", "ROMANS 3:23", "romans 3:23",
    "Romans 3vs23", "Romans 3 vs 23", "Romans 3vs.23", "Rom 3v23", "Rom 3 v 23", "Rom 3v.23", "Romans 3 vss 23",
    "Romans 3 verse 23", "Romans 3, verse 23", "Romans ch 3 vs 23", "Romans ch. 3 v 23", "Romans chp 3 vs 23",
    "Romans chap 3 verse 23", "Romans chapter 3 verse 23", "Romans Chapter 3, Verse 23", "Rm 3:23", "Ro 3:23",
  ])("%s → Romans 3:23", (t) => {
    expect(keys(t)).toEqual(["ROM.3.23"]);
    expect(findScriptureRefs(t)[0].text).toBe(t);
  });

  it("reads ranges written with verse markers or words", () => {
    expect(keys("Romans 3 vv 23-24")).toEqual(["ROM.3.23-ROM.3.24"]);
    expect(keys("Romans 3vs23-25")).toEqual(["ROM.3.23-ROM.3.25"]);
    expect(keys("Romans 3v23-4v1")).toEqual(["ROM.3.23-ROM.4.1"]);
    expect(keys("Romans 8:1 to 4")).toEqual(["ROM.8.1-ROM.8.4"]);
    expect(keys("Genesis 1 through 3")).toEqual(["GEN.1-GEN.3"]);
  });

  it("reads lists joined with commas, & and 'and'", () => {
    expect(keys("Romans 3vs23 and 6vs23")).toEqual(["ROM.3.23", "ROM.6.23"]);
    expect(keys("Romans 8:28 and 31")).toEqual(["ROM.8.28", "ROM.8.31"]);
    expect(keys("Psalm 23 & 24")).toEqual(["PSA.23", "PSA.24"]);
    expect(keys("Romans 8:28 and 1 Cor 13:4")).toEqual(["ROM.8.28", "1CO.13.4"]);
  });

  it.each([
    ["Philip 4:13", "PHP.4.13"], ["Phl 4:13", "PHP.4.13"], ["Php 4vs13", "PHP.4.13"], ["Jam 1:5", "JAS.1.5"],
    ["Ac 2:38", "ACT.2.38"], ["Phlm 6", "PHM.1.6"], ["Jon 2:2", "JON.2.2"], ["Is 53:5", "ISA.53.5"],
    ["Am 3:3", "AMO.3.3"], ["Mar 11:24", "MRK.11.24"], ["1st Cor 13vs4", "1CO.13.4"], ["1 Jo 4:8", "1JN.4.8"],
    ["Psm 23:1", "PSA.23.1"], ["Lu 1:37", "LUK.1.37"], ["Re 21:4", "REV.21.4"], ["Hb 11:1", "HEB.11.1"],
  ])("knows the abbreviation %s", (t, key) => {
    expect(keys(t)).toEqual([key]);
  });

  it.each([
    "The service is 3:30 today.", "It is 10:30 now", "I am 2 hours late", "We met Jon 2 days ago", "Jon 3 people came",
    "mar 3:15 meeting", "Act 2 of the play starts at 8", "re 2:30 call", "Team A vs 23 others", "I have 3 v 2 kids",
    "We sang verse 2 twice", "chapter 3 was long", "Mr 3:30 left", "Score was 3 vs 2", "we left at 5 and 6 others came",
  ])("leaves prose alone: %s", (t) => {
    expect(keys(t)).toEqual([]);
  });
});
