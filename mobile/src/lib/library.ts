import type { InsightScope, SeriesSummary } from "@/lib/ai/schema";
export type { SeriesSummary };
import { parseSingleRef, refKey } from "@shared/scripture/parse";
import { api } from "./api";
import { cached } from "./cache";
import { passageLabel } from "./notes";
import { supabase } from "./supabase";

/* ---------- search ---------- */

export interface SearchNote { id: string; title: string; note_type: "sermon" | "study"; minister_name: string | null; primary_scripture: string | null; snippet: string }
export interface SearchPassage { key: string; label: string; count: number }
export interface SearchSeries { id: string; title: string; count: number }

/** "<mark>grace</mark> makes" → [["", false], ["grace", true], [" makes", false]] for bolding the match. */
export function marked(snippet: string): [string, boolean][] {
  return snippet.split(/(<mark>.*?<\/mark>)/g).filter(Boolean).map((part) => {
    const m = /^<mark>(.*)<\/mark>$/.exec(part);
    return m ? [m[1], true] : [part, false];
  });
}

/**
 * Figma search: passages first (how people look for old notes), then notes, then series.
 * A query that reads as a reference ("Rom 8:28") searches by passage instead of words.
 */
export async function searchAll(q: string) {
  const query = q.trim();
  if (!query) return { passages: [], notes: [], series: [] };
  const ref = parseSingleRef(query);
  const key = ref ? refKey(ref) : null;
  const { data, error } = await supabase.rpc("search_notes", key ? { p_scripture: key, p_limit: 30 } : { q: query, p_limit: 30 });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { id: string; title: string; note_type: "sermon" | "study"; minister_name: string | null; snippet: string | null }[];

  const ids = rows.map((r) => r.id);
  const [extra, links, series] = await Promise.all([
    ids.length ? supabase.from("notes").select("id, primary_scripture").in("id", ids) : Promise.resolve({ data: [] }),
    ids.length
      ? supabase.from("note_scriptures").select("note_id, ref:scripture_references!inner(ref_key)").in("note_id", ids).neq("source_type", "removed")
      : Promise.resolve({ data: [] }),
    supabase.from("series").select("id, title, notes(id, deleted_at)").ilike("title", `%${query}%`).limit(5),
  ]);
  const primary = new Map(((extra.data ?? []) as { id: string; primary_scripture: string | null }[]).map((n) => [n.id, n.primary_scripture]));

  // Passages: the searched one, then the passages the matching notes mention most.
  const counts = new Map<string, number>();
  for (const l of (links.data ?? []) as { ref: { ref_key: string } | { ref_key: string }[] }[]) {
    const k = (Array.isArray(l.ref) ? l.ref[0] : l.ref)?.ref_key;
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const passages: SearchPassage[] = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, count]) => ({ key: k, label: passageLabel(k) ?? k, count }));
  if (key && !passages.some((p) => p.key === key)) passages.unshift({ key, label: passageLabel(key) ?? query, count: rows.length });

  return {
    passages: key ? passages.slice(0, 1) : passages,
    notes: rows.map((r) => ({ ...r, primary_scripture: primary.get(r.id) ?? null, snippet: (r.snippet ?? "").replace(/\s+/g, " ").trim() })),
    series: ((series.data ?? []) as { id: string; title: string; notes: { deleted_at: string | null }[] }[]).map((s) => ({ id: s.id, title: s.title, count: (s.notes ?? []).filter((n) => !n.deleted_at).length })),
  };
}

/* ---------- trash ---------- */

export interface TrashedNote { id: string; title: string; note_type: "sermon" | "study"; deleted_at: string }

export async function trashList(): Promise<TrashedNote[]> {
  return cached("trash", async () => {
    const { data, error } = await supabase.from("notes").select("id, title, note_type, deleted_at").not("deleted_at", "is", null).order("deleted_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as TrashedNote[];
  });
}

export async function restoreNote(id: string) {
  const { error } = await supabase.from("notes").update({ deleted_at: null }).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Permanently deletes everything in the trash, as the web's Empty trash does. */
export async function emptyTrash() {
  const { error } = await supabase.from("notes").delete().not("deleted_at", "is", null);
  if (error) throw new Error(error.message);
}

/** Notes are deleted for good 30 days after they were trashed. */
export function daysLeft(deletedAt: string) {
  const age = Math.floor((Date.now() - new Date(deletedAt).getTime()) / 86_400_000);
  return { age, left: Math.max(0, 30 - age) };
}

/* ---------- series ---------- */

export interface SeriesNote { id: string; title: string; note_date: string; note_type: "sermon" | "study"; series_position: number | null }

export async function seriesDetail(id: string) {
  return cached(`seriesDetail:${id}`, async () => {
    const [s, n] = await Promise.all([
      supabase.from("series").select("id, title, description").eq("id", id).maybeSingle(),
      supabase.from("notes").select("id, title, note_date, note_type, series_position").eq("series_id", id).is("deleted_at", null)
        .order("series_position", { ascending: true, nullsFirst: false }).order("note_date", { ascending: true }),
    ]);
    if (s.error) throw new Error(s.error.message);
    if (n.error) throw new Error(n.error.message);
    return { series: s.data as { id: string; title: string; description: string | null } | null, notes: (n.data ?? []) as SeriesNote[] };
  });
}

export async function renameSeries(id: string, title: string) {
  const clean = title.trim().slice(0, 200);
  if (!clean) throw new Error("A series needs a title.");
  const { error } = await supabase.from("series").update({ title: clean }).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Deleting a series keeps its sermons; only the grouping goes. */
export async function deleteSeries(id: string) {
  await supabase.from("notes").update({ series_position: null }).eq("series_id", id);
  const { error } = await supabase.from("series").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function reorderSeries(id: string, noteIds: string[]) {
  const results = await Promise.all(noteIds.map((noteId, i) => supabase.from("notes").update({ series_position: i + 1 }).eq("id", noteId).eq("series_id", id)));
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
}

export async function addNotesToSeries(id: string, noteIds: string[]) {
  const { data } = await supabase.from("notes").select("series_position").eq("series_id", id).order("series_position", { ascending: false, nullsFirst: false }).limit(1);
  let pos = data?.[0]?.series_position ?? 0;
  for (const noteId of noteIds) {
    pos += 1;
    const { error } = await supabase.from("notes").update({ series_id: id, series_position: pos }).eq("id", noteId);
    if (error) throw new Error(error.message);
  }
}

/** Sermons to offer when filling a series: every live sermon, with the series it's in now. */
export async function sermonsForSeries() {
  return cached("sermonsForSeries", async () => {
    const { data, error } = await supabase.from("notes").select("id, title, note_date, minister_name, series:series_id(id, title)").eq("note_type", "sermon").is("deleted_at", null).order("note_date", { ascending: false }).limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []).map((n) => ({ ...n, series: (Array.isArray(n.series) ? n.series[0] : n.series) ?? null })) as {
      id: string; title: string; note_date: string; minister_name: string | null; series: { id: string; title: string } | null;
    }[];
  });
}

/** "2–30 December", "28 Nov – 3 Dec", or one date. */
export function dateRange(dates: string[]) {
  if (!dates.length) return "";
  const sorted = [...dates].sort();
  const a = new Date(sorted[0] + "T00:00:00");
  const b = new Date(sorted[sorted.length - 1] + "T00:00:00");
  const month = (d: Date) => d.toLocaleDateString("en-GB", { month: "long" });
  if (sorted[0] === sorted[sorted.length - 1]) return `${a.getDate()} ${month(a)}`;
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return `${a.getDate()}–${b.getDate()} ${month(b)}`;
  const short = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${short(a)} – ${short(b)}`;
}

/* ---------- AI insights (series summary) ---------- */

export interface Insight { id: string; status: "pending" | "running" | "ready" | "failed"; content: unknown; error?: string | null }

export function getInsight(scope: InsightScope, targetId: string) {
  return api<{ insight: Insight | null; stale: boolean }>(`/api/ai/insights?scope=${scope}&targetId=${targetId}`);
}

export function startInsight(scope: InsightScope, targetId: string) {
  return api<{ insight: Insight | null; started: boolean }>("/api/ai/insights", { method: "POST", body: { scope, targetId } });
}

/* ---------- Return to ---------- */

/** The passage written on most recently, with how often and when (Home "Return to" card). */
export async function returnTo() {
  return cached("returnTo", async () => {
    const { data, error } = await supabase.from("scripture_library").select("ref_key, note_count, last_referenced").order("last_referenced", { ascending: false }).order("note_count", { ascending: false }).limit(1);
    if (error) throw new Error(error.message);
    const row = data?.[0] as { ref_key: string; note_count: number; last_referenced: string } | undefined;
    return row ?? null;
  });
}
