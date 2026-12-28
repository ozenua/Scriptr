/**
 * Rewrites spoken-style references, as they appear in transcripts, into the
 * written form the parser understands, e.g.
 *   "Romans chapter 8, verses 1 to 4" → "Romans 8:1-4"
 *   "John 3 verse 16"                  → "John 3:16"
 *   "Psalm chapter 23"                 → "Psalm 23"
 * Only used on a copy for detection; the transcript itself isn't changed.
 */
const RANGE = String.raw`(?:\s*(?:to|through|thru|until|-|–|—)\s*(\d{1,3}))?`;

export function normalizeSpokenRefs(text: string): string {
  return text
    .replace(new RegExp(String.raw`\bchapters?\s+(\d{1,3})\s*[,;]?\s*(?:and\s+|from\s+)?(?:verses?|vv?\.)\s+(\d{1,3})` + RANGE, "gi"),
      (_, c, a, b) => `${c}:${a}${b ? `-${b}` : ""}`)
    .replace(new RegExp(String.raw`\b(\d{1,3})\s*[,;]?\s*(?:from\s+)?(?:verses?|vv?\.)\s+(\d{1,3})` + RANGE, "gi"),
      (_, c, a, b) => `${c}:${a}${b ? `-${b}` : ""}`)
    .replace(/\bchapters?\s+(\d{1,3})\b/gi, "$1");
}
