"use client";

export interface Version {
  id: string;
  abbreviation: string;
  name: string;
}
export interface PassageResult {
  refKey: string;
  reference: string;
  bibleId: string;
  abbreviation: string;
  text: string;
  copyright: string | null;
}

/*
 * Browser cache for Bible text and the translation list.
 * - Only well-formed, successful responses are stored.
 * - Passages are capped (oldest dropped) so they never crowd out note drafts,
 *   which share localStorage (see editor/use-autosave.ts).
 * - Bump CACHE_VERSION when the response format changes: entries from older
 *   versions are deleted on the next page load.
 */
const CACHE_ROOT = "scriptr:bible:";
const CACHE_VERSION = "v2";
const VERSION_CACHE_KEY = `${CACHE_ROOT}versions:${CACHE_VERSION}`;
const PASSAGE_CACHE_PREFIX = `${CACHE_ROOT}passage:${CACHE_VERSION}:`;
const VERSION_CACHE_MS = 24 * 60 * 60 * 1000;
const PASSAGE_CACHE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PASSAGES = 150;

type Entry<T> = { at: number; value: T };

const isVersionList = (v: unknown): v is { versions: Version[]; defaultId: string } =>
  !!v && typeof v === "object" && Array.isArray((v as { versions?: unknown }).versions) && typeof (v as { defaultId?: unknown }).defaultId === "string";

const isPassage = (v: unknown): v is PassageResult =>
  !!v && typeof v === "object" && typeof (v as PassageResult).refKey === "string" && typeof (v as PassageResult).text === "string" && typeof (v as PassageResult).bibleId === "string";

function readEntry(key: string): Entry<unknown> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const e = JSON.parse(raw) as Partial<Entry<unknown>> | null;
    return e && typeof e.at === "number" && Number.isFinite(e.at) && "value" in e ? (e as Entry<unknown>) : null;
  } catch {
    return null;
  }
}

function drop(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

/** A stored value if it's fresh and the right shape; anything else is deleted. */
function readCache<T>(key: string, ttl: number, valid: (v: unknown) => v is T): T | null {
  const e = readEntry(key);
  const age = e ? Date.now() - e.at : NaN;
  if (e && age >= 0 && age < ttl && valid(e.value)) return e.value;
  drop(key); // stale, dated in the future, malformed or the wrong shape (a no-op when absent)
  return null;
}

/** Stored passages, oldest first. */
function passageKeys() {
  const out: { key: string; at: number }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(PASSAGE_CACHE_PREFIX)) out.push({ key, at: readEntry(key)?.at ?? 0 });
    }
  } catch {}
  return out.sort((a, b) => a.at - b.at);
}

/** Keep at most `keep` passages, dropping the oldest. */
function trimPassages(keep: number) {
  const keys = passageKeys();
  for (const { key } of keys.slice(0, Math.max(0, keys.length - keep))) drop(key);
}

/** Once per page load: delete entries from older cache versions, expired passages, and any over the cap. */
let swept = false;
function sweep() {
  if (swept) return;
  swept = true;
  try {
    const old: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(CACHE_ROOT) && key !== VERSION_CACHE_KEY && !key.startsWith(PASSAGE_CACHE_PREFIX)) old.push(key);
    }
    old.forEach(drop);
    for (const { key } of passageKeys()) readCache(key, PASSAGE_CACHE_MS, isPassage);
    trimPassages(MAX_PASSAGES);
  } catch {}
}

function writeCache<T>(key: string, value: T) {
  const raw = JSON.stringify({ at: Date.now(), value } satisfies Entry<T>);
  try {
    if (key.startsWith(PASSAGE_CACHE_PREFIX)) trimPassages(MAX_PASSAGES - 1);
    localStorage.setItem(key, raw);
  } catch {
    // Storage is full: drop the oldest Bible passages (never drafts) until this one fits.
    for (const { key: old } of passageKeys()) {
      drop(old);
      try {
        localStorage.setItem(key, raw);
        return;
      } catch {}
    }
    // Private mode or a full device should not prevent Bible text from loading.
  }
}

let versionsP: Promise<{ versions: Version[]; defaultId: string; error?: string }> | null = null;
export function loadVersions() {
  if (!versionsP) {
    sweep();
    const cached = readCache(VERSION_CACHE_KEY, VERSION_CACHE_MS, isVersionList);
    versionsP = cached
      ? Promise.resolve(cached)
      : fetch("/api/bible/versions")
          .then(async (r) => {
            const value = await r.json();
            if (r.ok && !value?.error && isVersionList(value) && value.versions.length) writeCache(VERSION_CACHE_KEY, value);
            return value;
          })
          .catch(() => ({ versions: [], defaultId: "", error: "offline" }));
  }
  return versionsP;
}

/** The user's preferred translation if it's still offered, else the default. */
export async function resolveBible(preferred: string | null | undefined) {
  const v = await loadVersions();
  return preferred && v.versions?.some((x) => x.id === preferred) ? preferred : v.defaultId || null;
}

const cache = new Map<string, Promise<PassageResult>>();

/**
 * A passage, from memory, the browser cache, or the API. Calls without a translation use
 * the server's current default, and are cached under that translation's id, so a change
 * of default never serves the old one.
 */
export function loadPassage(ref: string, bible?: string | null): Promise<PassageResult> {
  if (!bible) {
    return loadVersions().then((v) => (v.defaultId ? loadPassage(ref, v.defaultId) : fetchPassage(ref, null)));
  }
  const k = `${bible}|${ref}`;
  let p = cache.get(k);
  if (!p) {
    sweep();
    const persistentKey = `${PASSAGE_CACHE_PREFIX}${encodeURIComponent(k)}`;
    const cached = readCache(persistentKey, PASSAGE_CACHE_MS, isPassage);
    p = cached
      ? Promise.resolve(cached)
      : fetchPassage(ref, bible).then((passage) => {
          if (passage.bibleId === bible) writeCache(persistentKey, passage);
          return passage;
        });
    p.catch(() => cache.delete(k));
    cache.set(k, p);
  }
  return p;
}

function fetchPassage(ref: string, bible: string | null): Promise<PassageResult> {
  return fetch(`/api/bible/passage?ref=${encodeURIComponent(ref)}${bible ? `&bible=${encodeURIComponent(bible)}` : ""}`).then(
    async (r) => {
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error((j && typeof j.error === "string" && j.error) || "Couldn't load this passage.");
      if (!isPassage(j)) throw new Error("Couldn't load this passage.");
      return j;
    },
    () => {
      throw new Error("You're offline. Passages need an internet connection.");
    },
  );
}
