import { ALL_NAME_TOKENS, BOOK_BY_ID, BOOK_LOOKUP, MAX_VERSE, STRICT_NAMES } from "./books";

/**
 * A normalised scripture reference. People write the same verse many ways,
 * and all of these parse to Romans 3:23: "Romans 3:23", "Rom 3:23", "Rom. 3.23",
 * "Romans 3vs23", "Rom 3v23", "Rom 3 vs. 23", "Romans 3 verse 23",
 * "Romans ch 3 vs 23", "Romans chapter 3, verse 23", "ROMANS 3:23".
 *  - John 3:16        -> { chapter: 3, verse: 16, endChapter: 3, endVerse: 16 }
 *  - Romans 8:1-4     -> { chapter: 8, verse: 1,  endChapter: 8, endVerse: 4 }
 *  - Psalm 23         -> { chapter: 23, verse: null, endChapter: 23, endVerse: null }
 *  - Genesis 1-3      -> { chapter: 1, verse: null, endChapter: 3, endVerse: null }
 *  - John 3:16-4:2    -> { chapter: 3, verse: 16, endChapter: 4, endVerse: 2 }
 */
export interface ScriptureRef {
  book: string;
  chapter: number;
  verse: number | null;
  endChapter: number;
  endVerse: number | null;
}

export interface ScriptureMatch {
  ref: ScriptureRef;
  /** Offset of the first character of the reference in the source text. */
  start: number;
  /** Offset just past the last character. */
  end: number;
  text: string;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NAME_PATTERN = ALL_NAME_TOKENS.map((n) => escape(n).replace(/ /g, "\\s+")).join("|");

// "ch 3", "chp. 3", "chapter 3" before the chapter number.
const CHAPTER_WORD_SRC = "(?:chapters?|chapt|chap|chp|ch)\\.?";

// Roman / word prefixes need whitespace after them so "Isa" isn't read as "I Sa".
const MATCHER_SOURCE =
  "(?<![\\p{L}\\p{N}])" +
  "(?:(1st|2nd|3rd|first|second|third|iii|ii|i)\\s+|([123])\\s*)?" +
  `(${NAME_PATTERN})` +
  `\\.?(?=\\s*(?:${CHAPTER_WORD_SRC}\\s*)?\\d)`;

const PREFIX_NUM: Record<string, number> = {
  "1": 1, "2": 2, "3": 3,
  i: 1, ii: 2, iii: 3,
  first: 1, second: 2, third: 3,
  "1st": 1, "2nd": 2, "3rd": 3,
};

const CHAPTER_WORD = new RegExp(`^\\s*${CHAPTER_WORD_SRC}\\s*(?=\\d)`, "i");
// Hyphen, en dash, em dash, etc., or a written range ("1 to 4", "1 through 4").
const DASH = /^\s*[-\u2010-\u2015]\s*|^\s+(?:to|through|thru)\s+(?=\d)/i;
// "3:16", "3 : 16", UK style "3.16", and verse markers: "3v16", "3vs16",
// "3 vs. 16", "3 vv 16-18", "3 verse 16", "3, verses 16".
const VERSE_SEP = /^\s*:\s*|^\.(?=\d)|^\s*,?\s*(?:verses?|vers|vss?|vvs?|v)\.?\s*(?=\d)/i;
const LIST_SEP = /^\s*([,;&])\s*|^\s+(and)\s+(?=\d)/i;

class Cursor {
  constructor(public s: string, public pos: number) {}
  rest() {
    return this.s.slice(this.pos);
  }
  eat(re: RegExp): RegExpMatchArray | null {
    const m = this.rest().match(re);
    if (!m || m.index !== 0) return null;
    this.pos += m[0].length;
    return m;
  }
  peek(re: RegExp) {
    const m = this.rest().match(re);
    return !!m && m.index === 0;
  }
  int(): number | null {
    const m = this.eat(/^\s*(\d{1,3})(?!\d)/);
    return m ? parseInt(m[1], 10) : null;
  }
}

function valid(r: ScriptureRef): boolean {
  const bk = BOOK_BY_ID[r.book];
  if (!bk) return false;
  if (r.chapter < 1 || r.chapter > bk.chapters) return false;
  if (r.endChapter < r.chapter || r.endChapter > bk.chapters) return false;
  if (r.verse !== null) {
    if (r.verse < 1 || r.verse > MAX_VERSE) return false;
    if (r.endVerse === null || r.endVerse < 1 || r.endVerse > MAX_VERSE) return false;
    if (r.endChapter === r.chapter && r.endVerse < r.verse) return false;
  }
  return true;
}

/**
 * Find every scripture reference in `text`. Matches never overlap and are
 * returned in document order. Invalid references (unknown book, chapter out of
 * range, backwards ranges) are skipped.
 */
export function findScriptureRefs(text: string): ScriptureMatch[] {
  const out: ScriptureMatch[] = [];
  const re = new RegExp(MATCHER_SOURCE, "giu");
  let m: RegExpExecArray | null;

  while ((m = re.exec(text))) {
    const prefixRaw = (m[1] ?? m[2])?.toLowerCase();
    const nameRaw = m[3];
    const name = nameRaw.toLowerCase().replace(/\s+/g, " ");
    let start = m.index;
    const num = prefixRaw ? PREFIX_NUM[prefixRaw] : undefined;

    let bookId = BOOK_LOOKUP.get(num ? `${num} ${name}` : name);
    if (!bookId && num) {
      // e.g. "chapter 2 Genesis 1:1" — the number isn't part of the book.
      bookId = BOOK_LOOKUP.get(name);
      start = m.index + m[0].toLowerCase().lastIndexOf(nameRaw.toLowerCase());
    }
    if (!bookId) {
      re.lastIndex = m.index + 1;
      continue;
    }
    const book = BOOK_BY_ID[bookId];
    const singleChapter = book.chapters === 1;
    // Abbreviations that double as words ("Is", "Am") must be capitalised and have a verse.
    const strict = STRICT_NAMES.has(name);
    const capitalised = nameRaw[0] !== nameRaw[0].toLowerCase();
    if (strict && !capitalised) {
      re.lastIndex = m.index + 1;
      continue;
    }

    const c = new Cursor(text, m.index + m[0].length);
    c.eat(CHAPTER_WORD);
    const chapter = c.int();
    if (chapter === null) {
      re.lastIndex = m.index + 1;
      continue;
    }

    let ref: ScriptureRef | null = null;

    if (c.eat(VERSE_SEP)) {
      const verse = c.int();
      if (verse === null) {
        re.lastIndex = m.index + 1;
        continue;
      }
      ref = { book: bookId, chapter, verse, endChapter: chapter, endVerse: verse };
      const save = c.pos;
      if (c.eat(DASH)) {
        const n = c.int();
        if (n === null) c.pos = save;
        else if (c.eat(VERSE_SEP)) {
          const ev = c.int();
          if (ev === null) c.pos = save;
          else ref = { ...ref, endChapter: n, endVerse: ev };
        } else ref = { ...ref, endVerse: n };
      }
    } else {
      // Chapter-only references need a capitalised book token to avoid prose
      // like "my job 3 days".
      if (!capitalised || strict) {
        re.lastIndex = m.index + 1;
        continue;
      }
      if (singleChapter && chapter > 1) {
        // "Jude 3" means verse 3 of the only chapter.
        ref = { book: bookId, chapter: 1, verse: chapter, endChapter: 1, endVerse: chapter };
        const save = c.pos;
        if (c.eat(DASH)) {
          const n = c.int();
          if (n === null) c.pos = save;
          else ref = { ...ref, endVerse: n };
        }
      } else {
        ref = { book: bookId, chapter, verse: null, endChapter: chapter, endVerse: null };
        const save = c.pos;
        if (c.eat(DASH)) {
          const n = c.int();
          if (n === null || c.peek(VERSE_SEP)) c.pos = save;
          else ref = { ...ref, endChapter: n };
        }
      }
      if (/^[\p{L}\p{N}]/u.test(c.rest())) {
        re.lastIndex = m.index + 1;
        continue;
      }
    }

    if (!ref || !valid(ref)) {
      re.lastIndex = c.pos > m.index ? c.pos : m.index + 1;
      continue;
    }
    out.push({ ref, start, end: c.pos, text: text.slice(start, c.pos) });

    // Continuations: "Romans 8:28, 31", "Psalm 23; 24:1", "John 3:16; 4:2-4"
    let last = ref;
    for (;;) {
      const save = c.pos;
      const sep = c.eat(LIST_SEP);
      if (!sep) break;
      const partStart = c.pos;
      const x = c.int();
      if (x === null) {
        c.pos = save;
        break;
      }
      let next: ScriptureRef;
      if (c.eat(VERSE_SEP)) {
        const v = c.int();
        if (v === null) {
          c.pos = save;
          break;
        }
        next = { book: bookId, chapter: x, verse: v, endChapter: x, endVerse: v };
      } else if (sep[1] !== ";" && last.verse !== null) {
        next = { book: bookId, chapter: last.endChapter, verse: x, endChapter: last.endChapter, endVerse: x };
      } else if (singleChapter) {
        next = { book: bookId, chapter: 1, verse: x, endChapter: 1, endVerse: x };
      } else {
        next = { book: bookId, chapter: x, verse: null, endChapter: x, endVerse: null };
      }
      const rs = c.pos;
      if (c.eat(DASH)) {
        const n = c.int();
        if (n === null) c.pos = rs;
        else if (next.verse !== null && c.eat(VERSE_SEP)) {
          const ev = c.int();
          if (ev === null) c.pos = rs;
          else next = { ...next, endChapter: n, endVerse: ev };
        } else if (next.verse !== null) next = { ...next, endVerse: n };
        else next = { ...next, endChapter: n };
      }
      // A list item followed by a word is prose ("30 people"), unless it's a conjunction ("28 and 31").
      const followedByWord = /^\s*\p{L}/u.test(c.rest()) && !/^\s*(and|or|&)\b/i.test(c.rest());
      if (followedByWord || /^\d/.test(c.rest()) || !valid(next)) {
        c.pos = save;
        break;
      }
      out.push({ ref: next, start: partStart, end: c.pos, text: text.slice(partStart, c.pos) });
      last = next;
    }

    re.lastIndex = c.pos;
  }
  return out;
}

/** Canonical key, e.g. "JHN.3.16" or "ROM.8.1-ROM.8.4" (USFM book codes). */
export function refKey(r: ScriptureRef): string {
  const { book: b, chapter: c, verse: v, endChapter: ec, endVerse: ev } = r;
  if (v === null) return ec === c ? `${b}.${c}` : `${b}.${c}-${b}.${ec}`;
  if (ec === c && ev === v) return `${b}.${c}.${v}`;
  return `${b}.${c}.${v}-${b}.${ec}.${ev}`;
}

export function parseRefKey(key: string): ScriptureRef | null {
  const m = key.match(/^([1-3A-Z]{3})\.(\d+)(?:\.(\d+))?(?:-([1-3A-Z]{3})\.(\d+)(?:\.(\d+))?)?$/);
  if (!m) return null;
  const [, b, c, v, b2, ec, ev] = m;
  if (b2 && b2 !== b) return null;
  const ref: ScriptureRef = {
    book: b,
    chapter: +c,
    verse: v ? +v : null,
    endChapter: ec ? +ec : +c,
    endVerse: v ? (ev ? +ev : ec ? null : +v) : null,
  };
  if (ref.verse !== null && ref.endVerse === null) return null;
  return valid(ref) ? ref : null;
}

export function formatRef(r: ScriptureRef): string {
  const bk = BOOK_BY_ID[r.book];
  const single = r.verse === null ? r.chapter === r.endChapter : true;
  const name = bk.id === "PSA" && single ? "Psalm" : bk.name;
  const { chapter: c, verse: v, endChapter: ec, endVerse: ev } = r;
  if (v === null) return ec === c ? `${name} ${c}` : `${name} ${c}\u2013${ec}`;
  if (ec === c) return ev === v ? `${name} ${c}:${v}` : `${name} ${c}:${v}\u2013${ev}`;
  return `${name} ${c}:${v}\u2013${ec}:${ev}`;
}

/** Unique refs in first-seen order. */
export function uniqueRefs(matches: ScriptureMatch[]): { ref: ScriptureRef; key: string; position: number }[] {
  const seen = new Map<string, { ref: ScriptureRef; key: string; position: number }>();
  for (const mt of matches) {
    const key = refKey(mt.ref);
    if (!seen.has(key)) seen.set(key, { ref: mt.ref, key, position: mt.start });
  }
  return [...seen.values()];
}

/** Parse a single reference typed by the user (e.g. in "add scripture"). */
export function parseSingleRef(input: string): ScriptureRef | null {
  const trimmed = input.trim();
  // Allow lower-case chapter-only input in explicit fields.
  const cap = trimmed.replace(/^(\d\s*|[ivx]+\s+)?(\p{L})/iu, (_, p = "", l: string) => p + l.toUpperCase());
  const found = findScriptureRefs(cap);
  return found.length ? found[0].ref : null;
}
