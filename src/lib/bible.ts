import "server-only";
import { parseRefKey, formatRef, type ScriptureRef } from "@/lib/scripture/parse";

/**
 * API.Bible client (https://scripture.api.bible). The key stays server-side.
 * Responses go through Next's data cache for a day; the translation list is
 * whatever the key is licensed for, so the UI only offers supported versions.
 */
const BASE = process.env.BIBLE_API_BASE_URL ?? "https://rest.api.bible/v1";
const KEY = process.env.BIBLE_API_KEY;
/** API.Bible id for the King James Version. Override with BIBLE_DEFAULT_ID. */
export const DEFAULT_BIBLE_ID = process.env.BIBLE_DEFAULT_ID ?? "de4e12af7f28f599-02";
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
}

export interface Passage {
  refKey: string;
  reference: string;
  bibleId: string;
  abbreviation: string;
  text: string;
  copyright: string | null;
}

async function call<T>(path: string): Promise<T> {
  if (!KEY) throw new BibleError("Bible lookups aren't configured (BIBLE_API_KEY is missing).", 503);
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { "api-key": KEY },
      next: { revalidate: 60 * 60 * 24 },
    });
  } catch {
    throw new BibleError("The Bible service is unreachable right now.", 503);
  }
  if (res.status === 404) throw new BibleError("That passage isn't available in this translation.", 404);
  if (res.status === 401 || res.status === 403)
    throw new BibleError("This translation isn't available with the current Bible licence.", 403);
  if (!res.ok) throw new BibleError("The Bible service returned an error.", 502);
  return (await res.json()) as T;
}

export async function listVersions(): Promise<BibleVersion[]> {
  const data = await call<{
    data: { id: string; abbreviationLocal: string; abbreviation: string; nameLocal: string; name: string; language: { name: string; id: string } }[];
  }>("/bibles?language=eng&include-full-details=false");
  return data.data
    .map((b) => ({
      id: b.id,
      abbreviation: b.abbreviationLocal || b.abbreviation,
      name: b.nameLocal || b.name,
      language: b.language?.name ?? "English",
    }))
    .sort((a, b) => a.abbreviation.localeCompare(b.abbreviation));
}

const QS =
  "content-type=text&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true&include-verse-spans=false";

function tidy(text: string) {
  return text
    .replace(/\s*\[(\d+)\]\s*/g, (_, n) => ` [${n}] `)
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function getPassage(refKey: string, bibleId?: string | null): Promise<Passage> {
  const ref = parseRefKey(refKey);
  if (!ref) throw new BibleError("That reference couldn't be understood.", 400);
  const id = bibleId || DEFAULT_BIBLE_ID;
  if (!/^[\w-]+$/.test(id)) throw new BibleError("Unknown translation.", 400);

  type Resp = { data: { content: string; reference: string; copyright?: string; bibleId: string } };
  let content: string;
  let copyright: string | null = null;

  if (ref.verse === null) {
    const chapters = chapterKeys(ref).slice(0, MAX_CHAPTERS);
    const parts = await Promise.all(chapters.map((c) => call<Resp>(`/bibles/${id}/chapters/${c}?${QS}`)));
    content = parts
      .map((p, i) => (chapters.length > 1 ? `Chapter ${ref.chapter + i}\n${tidy(p.data.content)}` : tidy(p.data.content)))
      .join("\n\n");
    copyright = parts[0]?.data.copyright ?? null;
  } else {
    const p = await call<Resp>(`/bibles/${id}/passages/${refKey}?${QS}`);
    content = tidy(p.data.content);
    copyright = p.data.copyright ?? null;
  }

  const versions = await listVersions().catch(() => [] as BibleVersion[]);
  const abbreviation = versions.find((v) => v.id === id)?.abbreviation ?? "";
  return {
    refKey,
    reference: formatRef(ref),
    bibleId: id,
    abbreviation,
    text: content,
    copyright: copyright ? copyright.replace(/<[^>]+>/g, "").trim() : null,
  };
}

function chapterKeys(r: ScriptureRef) {
  const out: string[] = [];
  for (let c = r.chapter; c <= r.endChapter; c++) out.push(`${r.book}.${c}`);
  return out;
}
