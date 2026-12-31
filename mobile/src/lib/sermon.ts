import { api } from "./api";
import { hasOffline, OFFLINE_DEFAULT, offlinePassage } from "./offline-bible";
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

export function bibleVersions() {
  return api<{ versions: BibleVersion[]; defaultId: string }>("/api/bible/versions");
}

/**
 * A passage's text. BSB, KJV and WEB ship with the app and are read on the phone,
 * so they work offline; other translations come from the server, falling back to
 * the offline BSB when it can't be reached.
 */
export async function passage(key: string, bibleId?: string | null): Promise<Passage> {
  if (hasOffline(bibleId)) {
    const local = await offlinePassage(key, bibleId).catch(() => null);
    if (local) return local;
  }
  try {
    return await api<Passage>(`/api/bible/passage?ref=${encodeURIComponent(key)}${bibleId ? `&bible=${encodeURIComponent(bibleId)}` : ""}`);
  } catch (e) {
    const local = await offlinePassage(key, OFFLINE_DEFAULT).catch(() => null);
    if (local) return local;
    throw e;
  }
}

export async function preferredBible(): Promise<string | null> {
  const { data } = await supabase.from("user_preferences").select("default_bible_version").maybeSingle();
  return (data?.default_bible_version as string | null) ?? null;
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
