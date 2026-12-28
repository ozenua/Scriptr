import { describe, expect, it } from "vitest";
import { chapterVerses, usableTranslations, verseText, type HelloAoChapter } from "./bible-format";
import psalm23 from "./__fixtures__/bsb-psa-23.json";

const ch = psalm23 as unknown as HelloAoChapter;

describe("verseText", () => {
  it("drops footnote markers and inline headings, keeps poetry lines", () => {
    expect(
      verseText([{ text: "The LORD is my shepherd;", poem: 1 }, { noteId: 50 }, { text: "I shall not want.", poem: 2 }, { heading: "X" }]),
    ).toBe("The LORD is my shepherd;\nI shall not want.");
  });
  it("joins prose strings with spaces", () => {
    expect(verseText(["If I give all I possess,", { noteId: 42 }, "but have not love."])).toBe("If I give all I possess, but have not love.");
  });
});

describe("chapterVerses (real BSB Psalm 23)", () => {
  it("whole chapter has every verse, numbered", () => {
    const t = chapterVerses(ch);
    expect(t.startsWith("[1] ")).toBe(true);
    expect(t).toContain("[6] ");
    expect(t).toContain("The LORD is my shepherd;");
    expect(t).not.toMatch(/noteId|\{/);
  });
  it("slices a verse range", () => {
    const t = chapterVerses(ch, 2, 3);
    expect(t.startsWith("[2] ")).toBe(true);
    expect(t).toContain("[3] ");
    expect(t).not.toContain("[1] ");
    expect(t).not.toContain("[4] ");
  });
  it("single verse", () => {
    expect(chapterVerses(ch, 4, 4)).toMatch(/^\[4\] [^[]+$/);
  });
});

describe("usableTranslations", () => {
  it("keeps only English, commercially licensed, full-NT translations", () => {
    const out = usableTranslations([
      { id: "BSB", name: "Berean Standard Bible", shortName: "BSB", language: "eng", numberOfBooks: 66, license: { commercialUse: "allowed", publicDomain: true } },
      { id: "eng_leb", name: "Lexham", shortName: "LEB", language: "eng", numberOfBooks: 66, license: { commercialUse: "not-allowed" } },
      { id: "eng_e2t", name: "Jonah", shortName: "ETEJ", language: "eng", numberOfBooks: 1, license: { commercialUse: "allowed" } },
      { id: "fra_lsg", name: "Louis Segond", shortName: "LSG", language: "fra", numberOfBooks: 66, license: { commercialUse: "allowed" } },
      { id: "eng_net", name: "NET", shortName: "NETB", language: "eng", numberOfBooks: 66, license: null },
    ]);
    expect(out.map((v) => v.id)).toEqual(["BSB"]);
    expect(out[0].publicDomain).toBe(true);
  });
});

describe("translation labels", () => {
  const base = { language: "eng", license: { commercialUse: "allowed" } } as const;
  it("shows KJV for eng_kjv and makes duplicate short names unique", () => {
    const out = usableTranslations([
      { ...base, id: "eng_kjv", name: "King James Version", shortName: "KJAV", numberOfBooks: 66 },
      { ...base, id: "eng_weu", name: "WEB British Edition with Deuterocanon", shortName: "WEBBE", numberOfBooks: 81 },
      { ...base, id: "eng_webpb", name: "WEB British Edition", shortName: "WEBBE", numberOfBooks: 66 },
    ]);
    expect(out.map((v) => [v.id, v.abbreviation])).toEqual([
      ["eng_kjv", "KJV"],
      ["eng_webpb", "WEBBE"],
      ["eng_weu", "WEBBE 2"],
    ]);
  });
});
