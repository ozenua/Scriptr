import type { Note, NoteType, TiptapDoc } from "@shared/types";
import { formatRef, parseRefKey } from "@shared/scripture/parse";
import { api } from "./api";
import { cached, cacheUser, writeCache } from "./cache";
import { isOnline } from "./net";
import { localNote, overlayCards, overlayNote, serverId } from "./offline-notes";
import { supabase } from "./supabase";

export interface NoteCard {
  id: string;
  title: string;
  note_type: NoteType;
  note_date: string;
  minister_name: string | null;
  primary_scripture: string | null;
  updated_at: string;
  snippet: string;
  series: { id: string; title: string } | null;
  scriptureCount: number;
  study_topic: string | null;
  /** Has a finished AI summary (shows the coral Summary chip). */
  summary: boolean;
}

const CARD = "id, title, note_type, note_date, minister_name, primary_scripture, study_topic, updated_at, content_text, series:series_id(id, title), note_scriptures(source_type)";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toCard(n: any): NoteCard {
  return {
    id: n.id,
    title: n.title,
    note_type: n.note_type,
    note_date: n.note_date,
    minister_name: n.minister_name,
    primary_scripture: n.primary_scripture,
    updated_at: n.updated_at,
    snippet: String(n.content_text ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
    series: Array.isArray(n.series) ? (n.series[0] ?? null) : (n.series ?? null),
    scriptureCount: (n.note_scriptures ?? []).filter((s: { source_type: string }) => s.source_type !== "removed").length,
    study_topic: n.study_topic ?? null,
    summary: false,
  };
}

export type NoteOrder = "newest" | "oldest" | "title" | "updated";

/** Note cards, from the server or (offline) the last saved copy, with changes waiting to sync applied. */
export async function noteCards(opts: { type?: NoteType; limit?: number; seriesId?: string; order?: NoteOrder } = {}) {
  return overlayCards(await cached(`cards:${JSON.stringify(opts)}`, () => fetchCards(opts)), opts);
}

async function fetchCards(opts: { type?: NoteType; limit?: number; seriesId?: string; order?: NoteOrder }) {
  let q = supabase.from("notes").select(CARD).is("deleted_at", null);
  if (opts.type) q = q.eq("note_type", opts.type);
  if (opts.seriesId) q = q.eq("series_id", opts.seriesId);
  if (opts.order === "newest" || opts.order === "oldest") q = q.order("note_date", { ascending: opts.order === "oldest" });
  if (opts.order === "title") q = q.order("title", { ascending: true });
  const { data, error } = await q.order("updated_at", { ascending: false }).limit(opts.limit ?? 100);
  if (error) throw new Error(error.message);
  const cards = (data ?? []).map(toCard);
  // Untitled notes sort last under Title A–Z.
  if (opts.order === "title") cards.sort((a, b) => (!a.title.trim() ? 1 : 0) - (!b.title.trim() ? 1 : 0) || a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
  if (cards.length) {
    const { data: ready } = await supabase.from("ai_insights").select("target_id").eq("scope", "note_summary").eq("status", "ready").in("target_id", cards.map((c) => c.id));
    const done = new Set((ready ?? []).map((r) => r.target_id as string));
    for (const c of cards) c.summary = done.has(c.id);
  }
  return cards;
}

/* ---------- saved notes (migration 20270101000004) ---------- */

/** Whether a note is in your saved list. */
export async function isSaved(noteId: string) {
  const { data, error } = await supabase.from("saved_notes").select("note_id").eq("note_id", noteId).maybeSingle();
  if (error) throw new Error(savedError(error.message));
  return !!data;
}

/** Add a note to, or take it off, your saved list. */
export async function setSaved(noteId: string, on: boolean) {
  const { error } = on
    ? await supabase.from("saved_notes").upsert({ note_id: noteId }, { onConflict: "user_id,note_id", ignoreDuplicates: true })
    : await supabase.from("saved_notes").delete().eq("note_id", noteId);
  if (error) throw new Error(savedError(error.message));
}

/** Your saved notes, newest saved first (notes in the trash are left out). */
export function savedNotes(): Promise<NoteCard[]> {
  return cached("saved-notes", async () => {
    const { data, error } = await supabase.from("saved_notes").select(`saved_at, notes:note_id(${CARD}, deleted_at)`).order("saved_at", { ascending: false }).limit(200);
    if (error) throw new Error(savedError(error.message));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (data ?? []).map((r: any) => (Array.isArray(r.notes) ? r.notes[0] : r.notes)).filter((n) => n && !n.deleted_at).map(toCard);
  });
}

const savedError = (m: string) => (/saved_notes/.test(m) && /does not exist|schema cache|permission denied/.test(m) ? "Saved notes aren't available yet. Try again later." : m);

export interface SeriesCard {
  id: string;
  title: string;
  count: number;
  updated_at: string;
}

export function seriesList(limit = 50): Promise<SeriesCard[]> {
  return cached(`series:${limit}`, () => fetchSeries(limit));
}

async function fetchSeries(limit: number): Promise<SeriesCard[]> {
  const { data, error } = await supabase.from("series").select("id, title, updated_at, notes(id, deleted_at)").order("updated_at", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []).map((s) => ({
    id: s.id,
    title: s.title,
    updated_at: s.updated_at,
    count: ((s.notes ?? []) as { deleted_at: string | null }[]).filter((n) => !n.deleted_at).length,
  }));
}

export type FullNote = Note & { series: { id: string; title: string } | null };

/** A note to edit: one written offline, or the server's copy (saved for offline) with offline edits applied. */
export async function getNote(id: string): Promise<FullNote | null> {
  const local = await localNote(id);
  if (local) return local;
  const real = await serverId(id);
  const note = await cached(`note:${real}`, async () => {
    const { data, error } = await supabase.from("notes").select("*, series:series_id(id, title)").eq("id", real).is("deleted_at", null).maybeSingle();
    if (error) throw new Error(error.message);
    return data as FullNote | null;
  });
  return overlayNote(note);
}

/**
 * Saves your most recent notes on the phone, in full, so they open with no connection even
 * if you never opened them here. Runs in the background when online, at most every 10 minutes.
 */
let lastSaved = 0;
let savingFor: string | null = null;
export async function saveNotesForOffline(limit = 200) {
  const who = cacheUser();
  if (!who || !isOnline() || savingFor === who || Date.now() - lastSaved < 10 * 60 * 1000) return;
  savingFor = who;
  try {
    const { data, error } = await supabase
      .from("notes")
      .select("*, series:series_id(id, title)")
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(limit);
    if (error || !data || cacheUser() !== who) return;
    for (const n of data as FullNote[]) writeCache(`note:${n.id}`, n);
    lastSaved = Date.now();
  } finally {
    savingFor = null;
  }
}

/** Created through the web API so the server records scripture references the same way as on the web. */
export function createNote(note_type: NoteType) {
  return api<{ id: string }>("/api/notes", { method: "POST", body: { note_type } });
}

export interface SavePatch {
  title?: string;
  minister_name?: string | null;
  location?: string | null;
  study_topic?: string | null;
  primary_scripture?: string | null;
  note_date?: string;
  content?: TiptapDoc;
}

/** Autosave with the web's conflict check: the server rejects a save based on an older revision (409). */
export function saveNote(id: string, patch: SavePatch, baseRevision: number, force = false) {
  return api<{ id: string; revision: number; updated_at: string }>(`/api/notes/${id}`, { method: "PATCH", body: { ...patch, baseRevision, ...(force ? { force: true } : {}) } });
}

export function passageLabel(key: string | null) {
  const ref = key ? parseRefKey(key) : null;
  return ref ? formatRef(ref) : null;
}

const DAY = 86_400_000;
export function localISO(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** "Today", "Yesterday", or "28 December" (with the year when it isn't this year). */
export function dayLabel(iso: string, withWeekday = false) {
  const today = localISO();
  const d = new Date(iso + "T00:00:00");
  const weekday = d.toLocaleDateString("en-GB", { weekday: "long" });
  if (iso === today) return withWeekday ? `Today, ${weekday}` : "Today";
  if (iso === localISO(new Date(Date.now() - DAY))) return withWeekday ? `Yesterday, ${weekday}` : "Yesterday";
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) });
}

export function longDate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

export function groupByDay<T extends { note_date: string }>(items: T[]) {
  const groups: { day: string; items: T[] }[] = [];
  for (const it of items) {
    const g = groups[groups.length - 1];
    if (g && g.day === it.note_date) g.items.push(it);
    else groups.push({ day: it.note_date, items: [it] });
  }
  return groups;
}
