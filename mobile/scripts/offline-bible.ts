/**
 * Builds the offline Bibles in assets/bible from the Free Use Bible API
 * (https://bible.helloao.org): every English translation the web offers (licensed
 * for commercial use, at least a full New Testament), labelled exactly as the web's
 * picker labels them. Verse text is cleaned with the web's own verseText, so offline
 * passages read exactly like online ones. Also writes src/lib/bible-bundle.ts, the
 * list of bundled files the app requires.
 *
 *   node scripts/offline-bible.ts <download folder>
 *
 * Downloads (<id>.json, ~7 MB each) are kept in that folder and reused on later runs.
 *
 * Output: one gzipped file per book, assets/bible/<BOOK>.bible, shared by every translation.
 * Many translations word a verse identically (the WEB and KJV families especially), so each
 * distinct verse text is stored once:
 *   { v: [text, ...], t: { <translation id>: [[index of verse 1, ...], ...] } }
 * where t[id][chapter - 1][verse - 1] points into v, and -1 marks a verse the translation lacks.
 * Translations without the book are left out of t.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";
import { usableTranslations, verseText, type HelloAoChapter, type HelloAoTranslation } from "../../src/lib/bible-format.ts";

const API = "https://bible.helloao.org/api";
const cache = process.argv[2];
if (!cache) throw new Error("Pass a folder to keep the downloads in.");
mkdirSync(cache, { recursive: true });
const root = join(import.meta.dirname, "..");
const out = join(root, "assets", "bible");
mkdirSync(out, { recursive: true });

const catalogue = (await (await fetch(`${API}/available_translations.json`)).json()) as { translations: HelloAoTranslation[] };
const versions = usableTranslations(catalogue.translations);
console.log(`${versions.length} translations`);

// book -> translation id -> chapters of verse texts ("" where missing)
const byBook = new Map<string, Map<string, string[][]>>();
const meta: { id: string; abbreviation: string; name: string; publicDomain: boolean }[] = [];
for (const v of versions) {
  const raw = join(cache, `${v.id}.json`);
  if (!existsSync(raw)) {
    const res = await fetch(`${API}/${encodeURIComponent(v.id)}/complete.json`);
    if (!res.ok) throw new Error(`${v.id}: download failed (${res.status})`);
    writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  }
  const data = JSON.parse(readFileSync(raw, "utf8")) as { translation: { id: string }; books: { id: string; chapters: HelloAoChapter[] }[] };
  if (data.translation.id !== v.id) throw new Error(`${v.id}.json holds ${data.translation.id}`);
  for (const b of data.books) {
    const chapters = b.chapters.map((ch) => {
      const list: string[] = [];
      for (const c of ch.chapter.content) if (c.type === "verse") list[c.number - 1] = verseText(c.content);
      return Array.from(list, (t) => t ?? "");
    });
    if (!byBook.has(b.id)) byBook.set(b.id, new Map());
    byBook.get(b.id)!.set(v.id, chapters);
  }
  meta.push({ id: v.id, abbreviation: v.abbreviation, name: v.name, publicDomain: v.publicDomain });
  console.log(`${v.abbreviation.padEnd(8)} ${v.id.padEnd(10)} ${data.books.length} books`);
}

const written: string[] = [];
let raw = 0;
let packed = 0;
for (const [book, translations] of byBook) {
  // Distinct texts in reading order (chapter, verse, then translation), so a verse's
  // near-identical wordings sit side by side and compress well.
  const texts: string[] = [];
  const index = new Map<string, number>();
  const t: Record<string, number[][]> = {};
  const chapters = Math.max(...[...translations.values()].map((c) => c.length));
  for (const id of translations.keys()) t[id] = [];
  for (let c = 0; c < chapters; c++) {
    const verses = Math.max(...[...translations.values()].map((ch) => ch[c]?.length ?? 0));
    for (const [id, ch] of translations) if (ch[c]) t[id][c] = [];
    for (let n = 0; n < verses; n++) {
      for (const [id, ch] of translations) {
        if (!ch[c]) continue;
        const text = ch[c][n] ?? "";
        if (n >= ch[c].length) continue;
        if (!text) { t[id][c][n] = -1; continue; }
        let i = index.get(text);
        if (i === undefined) { i = texts.length; texts.push(text); index.set(text, i); }
        t[id][c][n] = i;
      }
    }
  }
  for (const id of Object.keys(t)) t[id] = Array.from(t[id], (ch) => ch ?? []);
  const json = Buffer.from(JSON.stringify({ v: texts, t }));
  const gz = gzipSync(json, { level: 9 });
  writeFileSync(join(out, `${book}.bible`), gz);
  written.push(book);
  raw += json.length;
  packed += gz.length;
}

// Drop files from earlier layouts or books no longer offered.
for (const f of readdirSync(out)) if (!written.some((b) => `${b}.bible` === f)) rmSync(join(out, f));

const metaLines = meta.map((m) => `  { id: ${JSON.stringify(m.id)}, abbreviation: ${JSON.stringify(m.abbreviation)}, name: ${JSON.stringify(m.name)}, publicDomain: ${m.publicDomain} },`);
const bookLines = written.map((b) => `  ${JSON.stringify(b)}: require("../../assets/bible/${b}.bible"),`);
writeFileSync(
  join(root, "src", "lib", "bible-bundle.ts"),
  `// Generated by scripts/offline-bible.ts. Do not edit by hand.
/** Every translation shipped with the app, in the web picker's order and labels. */
export const BUNDLED_BIBLES: { id: string; abbreviation: string; name: string; publicDomain: boolean }[] = [
${metaLines.join("\n")}
];

/** One gzipped file per book, holding that book in every translation (see scripts/offline-bible.ts). */
export const BOOK_ASSETS: Record<string, number> = {
${bookLines.join("\n")}
};
`,
);
console.log(`${meta.length} translations, ${written.length} books: ${(raw / 1e6).toFixed(0)} MB of text, ${(packed / 1e6).toFixed(1)} MB packed`);
