import { formatRef, parseRefKey } from "@shared/scripture/parse";
import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { BUNDLED_BIBLES } from "./bible-bundle";

/** Translations shipped with the app (built by scripts/offline-bible.ts), keyed by Free Use Bible API id. */
const BUNDLED: Record<string, number> = Object.fromEntries(BUNDLED_BIBLES.map((b) => [b.id, b.asset]));

/** The translations the app can show with no connection, for pickers. */
export const offlineVersions = BUNDLED_BIBLES.map(({ id, abbreviation, name }) => ({ id, abbreviation, name }));

/** Same default as the web (DEFAULT_BIBLE_ID). */
export const OFFLINE_DEFAULT = "BSB";

type OfflineBible = { id: string; abbreviation: string; name: string; publicDomain: boolean; books: Record<string, string[][]> };

// Each file is ~4 MB: read on first use and kept in memory, the two most recently used only.
const loaded = new Map<string, Promise<OfflineBible>>();

function load(id: string): Promise<OfflineBible> {
  let p = loaded.get(id);
  if (p) loaded.delete(id); // re-insert below, so the map stays in order of use
  else {
    p = (async () => {
      const asset = Asset.fromModule(BUNDLED[id]);
      await asset.downloadAsync();
      return JSON.parse(await new File(asset.localUri ?? asset.uri).text()) as OfflineBible;
    })();
    p.catch(() => loaded.delete(id)); // try again next time
  }
  loaded.set(id, p);
  while (loaded.size > 2) loaded.delete(loaded.keys().next().value!);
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
  const bible = await load(id);
  const book = bible.books[ref.book];
  if (!book) return null;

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
