/**
 * Canonical Protestant canon (66 books) keyed by USFM code, which is also the
 * book id used by the Free Use Bible API (e.g. /api/BSB/JHN/3.json).
 *
 * `names` are matched case-insensitively. Numbered books list their names
 * without the number; the number prefix ("1", "I", "First", "1st"...) is parsed
 * separately and combined via `numbered`.
 *
 * Abbreviations that are also everyday words or names ("Is", "Am", "Jon",
 * "Ac", "Mar") are listed in STRICT_NAMES: they only count when capitalised and
 * followed by a verse ("Is 53:5"), never in prose ("it is 3:30"). Chapter-only
 * refs always need a capitalised book token, see parse.ts.
 */
export type Testament = "OT" | "NT";

export interface BookInfo {
  id: string; // USFM code
  name: string; // display name
  chapters: number;
  testament: Testament;
  /** For numbered books: 1, 2 or 3. */
  number?: number;
  /** Names (without number prefix), lower-case. First entry is the full name. */
  names: string[];
}

const b = (
  id: string,
  name: string,
  chapters: number,
  testament: Testament,
  names: string[],
  number?: number,
): BookInfo => ({ id, name, chapters, testament, names, number });

const SAM = ["samuel", "sam", "sa", "sm"];
const KGS = ["kings", "kgs", "kin", "ki"];
const CHR = ["chronicles", "chron", "chr", "ch"];
const COR = ["corinthians", "cor", "co"];
const THE = ["thessalonians", "thess", "thes", "th"];
const TIM = ["timothy", "tim", "tm"];
const PET = ["peter", "pet", "pe", "pt", "ptr"];
const JOH = ["john", "jn", "jhn", "joh", "jo"];

export const BOOKS: BookInfo[] = [
  b("GEN", "Genesis", 50, "OT", ["genesis", "gen", "ge", "gn"]),
  b("EXO", "Exodus", 40, "OT", ["exodus", "exod", "exo", "ex"]),
  b("LEV", "Leviticus", 27, "OT", ["leviticus", "lev", "lv"]),
  b("NUM", "Numbers", 36, "OT", ["numbers", "num", "nm", "nb"]),
  b("DEU", "Deuteronomy", 34, "OT", ["deuteronomy", "deut", "deu", "dt"]),
  b("JOS", "Joshua", 24, "OT", ["joshua", "josh", "jos"]),
  b("JDG", "Judges", 21, "OT", ["judges", "judg", "jdg", "jdgs", "jg"]),
  b("RUT", "Ruth", 4, "OT", ["ruth", "rth", "ru"]),
  b("1SA", "1 Samuel", 31, "OT", SAM, 1),
  b("2SA", "2 Samuel", 24, "OT", SAM, 2),
  b("1KI", "1 Kings", 22, "OT", KGS, 1),
  b("2KI", "2 Kings", 25, "OT", KGS, 2),
  b("1CH", "1 Chronicles", 29, "OT", CHR, 1),
  b("2CH", "2 Chronicles", 36, "OT", CHR, 2),
  b("EZR", "Ezra", 10, "OT", ["ezra", "ezr"]),
  b("NEH", "Nehemiah", 13, "OT", ["nehemiah", "neh", "ne"]),
  b("EST", "Esther", 10, "OT", ["esther", "esth", "est", "es"]),
  b("JOB", "Job", 42, "OT", ["job", "jb"]),
  b("PSA", "Psalms", 150, "OT", ["psalms", "psalm", "pslm", "psm", "psa", "pss", "ps"]),
  b("PRO", "Proverbs", 31, "OT", ["proverbs", "prov", "prv", "pro", "pr"]),
  b("ECC", "Ecclesiastes", 12, "OT", ["ecclesiastes", "eccles", "eccl", "ecc", "qoh"]),
  b("SNG", "Song of Solomon", 8, "OT", [
    "song of solomon",
    "song of songs",
    "song of sol",
    "canticles",
    "song",
    "sos",
  ]),
  b("ISA", "Isaiah", 66, "OT", ["isaiah", "isa", "is"]),
  b("JER", "Jeremiah", 52, "OT", ["jeremiah", "jer", "je"]),
  b("LAM", "Lamentations", 5, "OT", ["lamentations", "lam", "la"]),
  b("EZK", "Ezekiel", 48, "OT", ["ezekiel", "ezek", "eze", "ezk"]),
  b("DAN", "Daniel", 12, "OT", ["daniel", "dan", "dn", "da"]),
  b("HOS", "Hosea", 14, "OT", ["hosea", "hos", "ho"]),
  b("JOL", "Joel", 3, "OT", ["joel", "jl"]),
  b("AMO", "Amos", 9, "OT", ["amos", "am"]),
  b("OBA", "Obadiah", 1, "OT", ["obadiah", "obad", "ob"]),
  b("JON", "Jonah", 4, "OT", ["jonah", "jnh", "jon"]),
  b("MIC", "Micah", 7, "OT", ["micah", "mic"]),
  b("NAM", "Nahum", 3, "OT", ["nahum", "nah"]),
  b("HAB", "Habakkuk", 3, "OT", ["habakkuk", "hab"]),
  b("ZEP", "Zephaniah", 3, "OT", ["zephaniah", "zeph", "zep", "zp"]),
  b("HAG", "Haggai", 2, "OT", ["haggai", "hag", "hg"]),
  b("ZEC", "Zechariah", 14, "OT", ["zechariah", "zech", "zec", "zc"]),
  b("MAL", "Malachi", 4, "OT", ["malachi", "mal", "ml"]),

  b("MAT", "Matthew", 28, "NT", ["matthew", "matt", "mat", "mt"]),
  b("MRK", "Mark", 16, "NT", ["mark", "mrk", "mar", "mk"]),
  b("LUK", "Luke", 24, "NT", ["luke", "luk", "lk", "lu"]),
  b("JHN", "John", 21, "NT", JOH),
  b("ACT", "Acts", 28, "NT", ["acts", "act", "ac"]),
  b("ROM", "Romans", 16, "NT", ["romans", "rom", "rm", "ro"]),
  b("1CO", "1 Corinthians", 16, "NT", COR, 1),
  b("2CO", "2 Corinthians", 13, "NT", COR, 2),
  b("GAL", "Galatians", 6, "NT", ["galatians", "gal", "ga"]),
  b("EPH", "Ephesians", 6, "NT", ["ephesians", "eph"]),
  b("PHP", "Philippians", 4, "NT", ["philippians", "philip", "phil", "php", "phl", "pp"]),
  b("COL", "Colossians", 4, "NT", ["colossians", "col", "cl"]),
  b("1TH", "1 Thessalonians", 5, "NT", THE, 1),
  b("2TH", "2 Thessalonians", 3, "NT", THE, 2),
  b("1TI", "1 Timothy", 6, "NT", TIM, 1),
  b("2TI", "2 Timothy", 4, "NT", TIM, 2),
  b("TIT", "Titus", 3, "NT", ["titus", "tit"]),
  b("PHM", "Philemon", 1, "NT", ["philemon", "philem", "phlm", "phmn", "phm"]),
  b("HEB", "Hebrews", 13, "NT", ["hebrews", "heb", "hb"]),
  b("JAS", "James", 5, "NT", ["james", "jam", "jas", "jm"]),
  b("1PE", "1 Peter", 5, "NT", PET, 1),
  b("2PE", "2 Peter", 3, "NT", PET, 2),
  b("1JN", "1 John", 5, "NT", JOH, 1),
  b("2JN", "2 John", 1, "NT", JOH, 2),
  b("3JN", "3 John", 1, "NT", JOH, 3),
  b("JUD", "Jude", 1, "NT", ["jude", "jud"]),
  b("REV", "Revelation", 22, "NT", ["revelation", "revelations", "rev", "rv", "re"]),
];

export const BOOK_BY_ID: Record<string, BookInfo> = Object.fromEntries(
  BOOKS.map((bk) => [bk.id, bk]),
);

export const BOOK_ORDER: Record<string, number> = Object.fromEntries(
  BOOKS.map((bk, i) => [bk.id, i]),
);

/** "1 john" | "john" -> book id */
export const BOOK_LOOKUP: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const bk of BOOKS) {
    for (const n of bk.names) {
      m.set(bk.number ? `${bk.number} ${n}` : n, bk.id);
    }
  }
  return m;
})();

/** Every distinct name token, longest first, for building the matcher. */
export const ALL_NAME_TOKENS: string[] = Array.from(
  new Set(BOOKS.flatMap((bk) => bk.names)),
).sort((a, b2) => b2.length - a.length);

/**
 * Abbreviations that are also common words or names. They only count when
 * capitalised and followed by a verse, e.g. "Is 53:5" but not "it is 3:30".
 */
export const STRICT_NAMES: ReadonlySet<string> = new Set([
  "is", "am", "jon", "ac", "act", "mar", "es", "re", "jo", "pp", "lu", "cl", "hb", "hg", "zp", "zc", "ml",
]);

/** Max verse number in any chapter of the Bible (Psalm 119). */
export const MAX_VERSE = 176;
