/**
 * Pure helpers for the Free Use Bible API (https://bible.helloao.org) chapter
 * format. Kept free of server-only imports so they can be unit-tested.
 */

export type VerseItem =
  | string
  | { text: string; poem?: number; wordsOfJesus?: boolean; descriptive?: boolean }
  | { heading: string }
  | { lineBreak: true; paragraph?: string }
  | { noteId: number };

export type ChapterContent =
  | { type: "heading"; content: string[] }
  | { type: "line_break"; paragraph?: string }
  | { type: "hebrew_subtitle"; content: VerseItem[] }
  | { type: "verse"; number: number; content: VerseItem[] };

export interface HelloAoChapter {
  numberOfVerses: number;
  chapter: { number: number; content: ChapterContent[] };
}

export interface HelloAoTranslation {
  id: string;
  name: string;
  shortName?: string;
  englishName?: string;
  language: string;
  licenseUrl?: string;
  license?: { commercialUse?: string; publicDomain?: boolean; attribution?: string } | null;
  numberOfBooks?: number;
}

/** Plain text of one verse: footnote markers and inline headings dropped, poetry lines kept. */
export function verseText(items: VerseItem[]): string {
  let out = "";
  for (const it of items) {
    if (typeof it === "string") out += (out && !out.endsWith("\n") ? " " : "") + it;
    else if ("text" in it) {
      const sep = !out || out.endsWith("\n") ? "" : it.poem ? "\n" : " ";
      out += sep + it.text;
    } else if ("lineBreak" in it) out += out && !out.endsWith("\n") ? "\n" : "";
    // { heading } and { noteId } are intentionally skipped
  }
  return out.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
}

/**
 * Verses `from`..`to` (inclusive; null = to the end) of a chapter, formatted as
 * "[1] text [2] text" — the format the passage views render.
 */
export function chapterVerses(ch: HelloAoChapter, from = 1, to: number | null = null): string {
  const parts: string[] = [];
  for (const c of ch.chapter.content) {
    if (c.type !== "verse") continue;
    if (c.number < from || (to !== null && c.number > to)) continue;
    const t = verseText(c.content);
    if (t) parts.push(`[${c.number}] ${t}`);
  }
  return parts.join(" ");
}

/** Labels people recognise, where the API's short name differs. */
const LABEL: Record<string, string> = { eng_kjv: "KJV" };

/** Translations Scriptr may show: English, licensed for commercial use, at least a full New Testament. */
export function usableTranslations(list: HelloAoTranslation[]) {
  const out = list
    .filter((t) => t.language === "eng" && t.license?.commercialUse === "allowed" && (t.numberOfBooks ?? 0) >= 27)
    .map((t) => ({
      id: t.id,
      abbreviation: LABEL[t.id] ?? (t.shortName || t.id),
      name: t.englishName || t.name,
      language: "English",
      publicDomain: !!t.license?.publicDomain,
      licenseUrl: t.licenseUrl ?? null,
      books: t.numberOfBooks ?? 0,
    }))
    // Fewer books first, so the plain edition keeps the short label over the one with Deuterocanon / Apocrypha.
    .sort((a, b) => a.abbreviation.localeCompare(b.abbreviation) || a.books - b.books);
  // Some translations share a short name (e.g. two "WEBBE" editions); make every label unique.
  const seen = new Map<string, number>();
  return out.map((row) => {
    const { books, ...v } = row;
    void books;
    const n = (seen.get(v.abbreviation) ?? 0) + 1;
    seen.set(v.abbreviation, n);
    return n === 1 ? v : { ...v, abbreviation: `${v.abbreviation} ${n}` };
  });
}
