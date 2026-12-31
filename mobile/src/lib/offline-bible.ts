import { formatRef, parseRefKey } from "@shared/scripture/parse";
import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { gunzipSync, strFromU8 } from "fflate";
import { BOOK_ASSETS, BUNDLED_BIBLES } from "./bible-bundle";

/** Translations shipped with the app (built by scripts/offline-bible.ts), keyed by Free Use Bible API id. */
const BUNDLED = Object.fromEntries(BUNDLED_BIBLES.map((b) => [b.id, b]));

/** The translations the app can show with no connection, for pickers. */
export const offlineVersions = BUNDLED_BIBLES.map(({ id, abbreviation, name }) => ({ id, abbreviation, name }));

/** Same default as the web (DEFAULT_BIBLE_ID). */
export const OFFLINE_DEFAULT = "BSB";

/** One book in every translation: distinct verse texts, and per translation the index of each verse's text (-1: none). */
type BookFile = { v: string[]; t: Record<string, number[][]> };

// A book file is a few hundred KB packed (a few MB unpacked): unpacked on first use,
// and the three most recently used kept in memory.
const loaded = new Map<string, Promise<BookFile>>();

function load(book: string): Promise<BookFile> {
  let p = loaded.get(book);
  if (p) loaded.delete(book); // re-insert below, so the map stays in order of use
  else {
    p = (async () => {
      const asset = Asset.fromModule(BOOK_ASSETS[book]);
      await asset.downloadAsync();
      const packed = await new File(asset.localUri ?? asset.uri).bytes();
      return JSON.parse(strFromU8(gunzipSync(packed))) as BookFile;
    })();
    p.catch(() => loaded.delete(book)); // try again next time
  }
  loaded.set(book, p);
  while (loaded.size > 3) loaded.delete(loaded.keys().next().value!);
  return p;
}

export const hasOffline = (bibleId: string | null | undefined) => !!BUNDLED[bibleId || OFFLINE_DEFAULT];

/**
 * A passage from a bundled translation, in the web's format ("[1] text [2] text",
 * "Chapter n" headings when it spans chapters). Null if the reference or translation
 * isn't available offline.
 */
export async function offlinePassage(refKey: string, bibleId?: string | null) {
  const id = bibleId || OFFLINE_DEFAULT;
  const ref = parseRefKey(refKey);
  if (!ref || !BUNDLED[id]) return null;
  if (!BOOK_ASSETS[ref.book]) return null;
  const file = await load(ref.book);
  const indexes = file.t[id];
  if (!indexes) return null; // this translation doesn't have the book
  const book = indexes.map((ch) => ch.map((i) => (i < 0 ? "" : file.v[i])));
  const bible = BUNDLED[id];

  const parts: string[] = [];
  for (let c = ref.chapter; c <= ref.endChapter && c - ref.chapter < 5; c++) {
    const verses = book[c - 1];
    if (!verses) break;
    const from = c === ref.chapter && ref.verse !== null ? ref.verse : 1;
    const to = c === ref.endChapter && ref.endVerse !== null ? ref.endVerse : verses.length;
    const body = verses
      .slice(from - 1, to)
      .map((t, i) => (t ? `[${from + i}] ${t}` : ""))
      .filter(Boolean)
      .join(" ");
    if (body) parts.push(ref.endChapter > ref.chapter ? `Chapter ${c}\n${body}` : body);
  }
  if (!parts.length) return null;
  return {
    refKey,
    reference: formatRef(ref),
    bibleId: id,
    abbreviation: bible.abbreviation,
    text: parts.join("\n\n"),
    copyright: `${bible.name}${bible.publicDomain ? " · Public domain" : ""} · via the Free Use Bible API`,
  };
}
