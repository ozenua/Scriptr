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

let versionsP: Promise<{ versions: Version[]; defaultId: string; error?: string }> | null = null;
export function loadVersions() {
  versionsP ??= fetch("/api/bible/versions")
    .then((r) => r.json())
    .catch(() => ({ versions: [], defaultId: "", error: "offline" }));
  return versionsP;
}

/** The user's preferred translation if it's still offered, else the default. */
export async function resolveBible(preferred: string | null | undefined) {
  const v = await loadVersions();
  return preferred && v.versions?.some((x) => x.id === preferred) ? preferred : v.defaultId || null;
}

const cache = new Map<string, Promise<PassageResult>>();
export function loadPassage(ref: string, bible?: string | null): Promise<PassageResult> {
  const k = `${bible ?? ""}|${ref}`;
  let p = cache.get(k);
  if (!p) {
    p = fetch(`/api/bible/passage?ref=${encodeURIComponent(ref)}${bible ? `&bible=${encodeURIComponent(bible)}` : ""}`).then(
      async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error ?? "Couldn't load this passage.");
        return j as PassageResult;
      },
      () => {
        throw new Error("You're offline. Passages need an internet connection.");
      },
    );
    p.catch(() => cache.delete(k));
    cache.set(k, p);
  }
  return p;
}
