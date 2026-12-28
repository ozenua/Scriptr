import "server-only";
import { parseRefKey, formatRef } from "@/lib/scripture/parse";
import { chapterVerses, usableTranslations, type HelloAoChapter, type HelloAoTranslation } from "@/lib/bible-format";

/**
 * Free Use Bible API client (https://bible.helloao.org). No key needed; the
 * data is static JSON, so chapters are cached for a long time. Only English
 * translations whose licence allows commercial use are offered (PRD 8.5).
 */
const BASE = process.env.BIBLE_API_BASE_URL ?? "https://bible.helloao.org/api";
/** Berean Standard Bible: modern English, public domain. Override with BIBLE_DEFAULT_ID. */
export const DEFAULT_BIBLE_ID = process.env.BIBLE_DEFAULT_ID ?? "BSB";
const MAX_CHAPTERS = 5;

export class BibleError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export interface BibleVersion {
  id: string;
  abbreviation: string;
  name: string;
  language: string;
  publicDomain: boolean;
  licenseUrl: string | null;
}

export interface Passage {
  refKey: string;
  reference: string;
  bibleId: string;
  abbreviation: string;
  text: string;
  copyright: string | null;
}

async function call<T>(path: string, revalidate: number): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { next: { revalidate } });
  } catch {
    throw new BibleError("The Bible service is unreachable right now.", 503);
  }
  if (res.status === 404) throw new BibleError("That passage isn't available in this translation.", 404);
  if (!res.ok) throw new BibleError("The Bible service returned an error.", 502);
  return (await res.json()) as T;
}

// The full catalogue is ~1.3 MB, so keep the short filtered list in memory
// rather than re-reading and re-filtering it on every passage lookup.
const VERSIONS_TTL = 1000 * 60 * 60 * 24;
let versionsCache: { at: number; list: Promise<BibleVersion[]> } | null = null;

export async function listVersions(): Promise<BibleVersion[]> {
  if (versionsCache && Date.now() - versionsCache.at < VERSIONS_TTL) return versionsCache.list;
  const list = call<{ translations: HelloAoTranslation[] }>("/available_translations.json", 60 * 60 * 24).then((d) =>
    usableTranslations(d.translations ?? []),
  );
  versionsCache = { at: Date.now(), list };
  list.catch(() => {
    if (versionsCache?.list === list) versionsCache = null; // don't cache a failure
  });
  return list;
}

export async function getPassage(refKey: string, bibleId?: string | null): Promise<Passage> {
  const ref = parseRefKey(refKey);
  if (!ref) throw new BibleError("That reference couldn't be understood.", 400);

  const versions = await listVersions();
  const id = bibleId || DEFAULT_BIBLE_ID;
  const version = versions.find((v) => v.id === id);
  if (!version) throw new BibleError("That translation isn't available. Choose another one from the menu.", 400);

  const chapters: number[] = [];
  for (let c = ref.chapter; c <= ref.endChapter && chapters.length < MAX_CHAPTERS; c++) chapters.push(c);
  const data = await Promise.all(
    chapters.map((c) => call<HelloAoChapter>(`/${encodeURIComponent(id)}/${ref.book}/${c}.json`, 60 * 60 * 24 * 30)),
  );

  if (ref.verse !== null && ref.verse > data[0].numberOfVerses)
    throw new BibleError(`${formatRef({ ...ref, endChapter: ref.chapter, endVerse: ref.verse })} doesn't exist in this translation.`, 404);

  const text = data
    .map((ch, i) => {
      const c = chapters[i];
      const first = c === ref.chapter;
      const last = c === ref.endChapter;
      const from = first && ref.verse !== null ? ref.verse : 1;
      const to = last && ref.endVerse !== null ? ref.endVerse : null;
      const body = chapterVerses(ch, from, to);
      return chapters.length > 1 ? `Chapter ${c}\n${body}` : body;
    })
    .join("\n\n");
  if (!text) throw new BibleError("That passage isn't available in this translation.", 404);

  return {
    refKey,
    reference: formatRef(ref),
    bibleId: id,
    abbreviation: version.abbreviation,
    text,
    copyright: `${version.name}${version.publicDomain ? " · Public domain" : ""} · via the Free Use Bible API`,
  };
}
