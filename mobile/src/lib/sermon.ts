import AsyncStorage from "@react-native-async-storage/async-storage";
import { findScriptureRefs, uniqueRefs } from "@shared/scripture/parse";
import { api } from "./api";
import { cached, readCache } from "./cache";
import { isOnline } from "./net";
import { hasOffline, OFFLINE_DEFAULT, offlinePassage, offlineVersions } from "./offline-bible";
import { supabase } from "./supabase";

/** Distinct non-empty values of a notes column, most recently used first. */
async function recentValues(column: "minister_name" | "location", limit: number): Promise<string[]> {
  const { data, error } = await supabase
    .from("notes")
    .select(column)
    .is("deleted_at", null)
    .not(column, "is", null)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  const seen = new Map<string, string>();
  for (const row of (data ?? []) as Record<string, string | null>[]) {
    const v = row[column]?.trim();
    if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
  }
  return [...seen.values()].slice(0, limit);
}

export const recentPreachers = (limit = 6) => recentValues("minister_name", limit);
export const recentLocations = (limit = 5) => recentValues("location", limit);

async function userId() {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("You've been signed out. Sign in again.");
  return id;
}

export async function createSeries(title: string) {
  const clean = title.trim().slice(0, 200);
  if (!clean) throw new Error("A series needs a title.");
  const { data, error } = await supabase.from("series").insert({ title: clean, user_id: await userId() }).select("id, title").single();
  if (error) throw new Error(error.message);
  return data as { id: string; title: string };
}

/** Puts a note at the end of a series (or takes it out with null), as the web's "add to series" does. */
export async function setNoteSeries(noteId: string, seriesId: string | null) {
  let position: number | null = null;
  if (seriesId) {
    const { data } = await supabase
      .from("notes")
      .select("series_position")
      .eq("series_id", seriesId)
      .order("series_position", { ascending: false, nullsFirst: false })
      .limit(1);
    position = (data?.[0]?.series_position ?? 0) + 1;
  }
  const { error } = await supabase.from("notes").update({ series_id: seriesId, series_position: position }).eq("id", noteId);
  if (error) throw new Error(error.message);
}

/** Moves a note to the trash; it can be restored from the web. */
export async function trashNote(id: string) {
  const { error } = await supabase.from("notes").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}

/* ---------- Bible ---------- */

export interface BibleVersion { id: string; abbreviation: string; name: string }
export interface Passage { refKey: string; reference: string; bibleId: string; abbreviation: string; text: string; copyright: string | null }

/**
 * Translations for the picker. Online: the server's list (saved for later). Offline: the saved
 * list, or the translations that ship with the app — never an empty picker.
 */
export async function bibleVersions(): Promise<{ versions: BibleVersion[]; defaultId: string }> {
  const fallback = { versions: offlineVersions, defaultId: OFFLINE_DEFAULT };
  try {
    const v = await cached("bible-versions", () => api<{ versions: BibleVersion[]; defaultId: string }>("/api/bible/versions"));
    return v?.versions?.length ? v : fallback;
  } catch {
    return fallback;
  }
}

/* Passages you've opened are remembered on the phone (up to MAX_REMEMBERED), so they open
   instantly next time, online or not. Shared by every signed-in user: Bible text isn't private. */
const REMEMBERED_KEY = "scriptr.passages:v1";
const MAX_REMEMBERED = 400;
let remembered: Map<string, Passage> | null = null;
let rememberedLoad: Promise<Map<string, Passage>> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function rememberedPassages() {
  if (remembered) return Promise.resolve(remembered);
  rememberedLoad ??= AsyncStorage.getItem(REMEMBERED_KEY)
    .then((raw) => {
      const list = raw ? (JSON.parse(raw) as [string, Passage][]) : [];
      return new Map(Array.isArray(list) ? list.filter(([, p]) => p && typeof p.text === "string") : []);
    })
    .catch(() => new Map<string, Passage>())
    .then((m) => (remembered = m));
  return rememberedLoad;
}

function remember(k: string, p: Passage) {
  if (!remembered) return;
  remembered.delete(k); // re-insert, so the map stays in order of use
  remembered.set(k, p);
  while (remembered.size > MAX_REMEMBERED) remembered.delete(remembered.keys().next().value!);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (remembered) AsyncStorage.setItem(REMEMBERED_KEY, JSON.stringify([...remembered])).catch(() => {});
  }, 800);
}

/** Server request for a passage, given up after a few seconds so a weak signal never hangs the sheet. */
function serverPassage(key: string, bibleId: string) {
  const request = api<Passage>(`/api/bible/passage?ref=${encodeURIComponent(key)}&bible=${encodeURIComponent(bibleId)}`);
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Couldn't load this passage in time.")), 6000));
  return Promise.race([request, timeout]);
}

/**
 * A passage's text, fastest source first: passages opened before (kept on the phone), then the
 * translations that ship with the app (read on the phone, no connection needed), then the server.
 * Offline, or if the server fails, a translation that isn't on the phone falls back to the offline BSB.
 */
export async function passage(key: string, bibleId?: string | null): Promise<Passage> {
  const id = bibleId || OFFLINE_DEFAULT;
  const k = `${id}|${key}`;
  const mem = (await rememberedPassages()).get(k);
  if (mem) {
    remember(k, mem);
    return mem;
  }
  if (hasOffline(id)) {
    const local = await offlinePassage(key, id).catch(() => null);
    if (local) {
      remember(k, local);
      return local;
    }
  }
  const fallback = async (e: unknown) => {
    const local = await offlinePassage(key, OFFLINE_DEFAULT).catch(() => null);
    if (local) return local;
    throw e instanceof Error ? e : new Error("Couldn't load this passage.");
  };
  if (!isOnline()) return fallback(new Error("You're offline, and this translation isn't on the phone."));
  try {
    const p = await serverPassage(key, id);
    remember(k, p);
    return p;
  } catch (e) {
    return fallback(e);
  }
}

/**
 * Gets a note's passages ready in the background, so tapping a reference shows the verse at once.
 * Runs one at a time and stops early if the note is closed (pass a `live` check).
 */
export async function warmPassages(text: string, bibleId: string | null, live: () => boolean = () => true) {
  const keys = uniqueRefs(findScriptureRefs(text)).map((r) => r.key).slice(0, 40);
  for (const key of keys) {
    if (!live()) return;
    await passage(key, bibleId).catch(() => null);
  }
}

/** Your preferred translation (saved for offline; the last known choice when there's no connection). */
export async function preferredBible(): Promise<string | null> {
  if (!isOnline()) return (await readCache<string | null>("preferred-bible").catch(() => null)) ?? null;
  return cached("preferred-bible", async () => {
    const { data } = await supabase.from("user_preferences").select("default_bible_version").maybeSingle();
    return (data?.default_bible_version as string | null) ?? null;
  }).catch(() => null);
}

/** Other notes that mention this passage, newest first. */
export async function notesWithRef(key: string, exceptId: string) {
  const { data, error } = await supabase
    .from("note_scriptures")
    .select("note:notes!inner(id, title, note_date, deleted_at), ref:scripture_references!inner(ref_key)")
    .eq("ref.ref_key", key)
    .neq("source_type", "removed")
    .is("note.deleted_at", null)
    .limit(50);
  if (error) throw new Error(error.message);
  const notes = (data ?? []).map((r) => (Array.isArray(r.note) ? r.note[0] : r.note) as { id: string; title: string; note_date: string });
  return notes.filter((n) => n && n.id !== exceptId).sort((a, b) => b.note_date.localeCompare(a.note_date));
}

/* ---------- AI and photos ---------- */

export function summarise(text: string) {
  return api<{ summary: string; bullets: string[] }>("/api/summarize", { method: "POST", body: { text } });
}

/** Reads handwriting or print from a photo (a data: URL). */
export function readPhoto(dataUrl: string) {
  return api<{ text: string }>("/api/notes/read-photo", { method: "POST", body: { images: [dataUrl] } });
}
