import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NoteType } from "@/lib/types";

export interface NoteCardData {
  id: string;
  title: string;
  note_type: NoteType;
  note_date: string;
  minister_name: string | null;
  updated_at: string;
  series: { id: string; title: string } | null;
  topics: { id: string; name: string }[];
  scriptureCount: number;
  snippet?: string | null;
}

export const CARD_SELECT =
  "id, title, note_type, note_date, minister_name, updated_at, content_text, series_id, series_position, series:series_id(id, title), note_topics(topics(id, name)), note_scriptures(source_type)";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toCard(n: any): NoteCardData {
  return {
    id: n.id,
    title: n.title,
    note_type: n.note_type,
    note_date: n.note_date,
    minister_name: n.minister_name,
    updated_at: n.updated_at,
    series: Array.isArray(n.series) ? (n.series[0] ?? null) : (n.series ?? null),
    topics: (n.note_topics ?? []).map((t: { topics: unknown }) => (Array.isArray(t.topics) ? t.topics[0] : t.topics)).filter(Boolean),
    scriptureCount: (n.note_scriptures ?? []).filter((s: { source_type: string }) => s.source_type !== "removed").length,
    snippet: n.snippet ?? (n.content_text ? String(n.content_text).slice(0, 160) : null),
  };
}

export async function noteCards(supabase: SupabaseClient, opts: { ids?: string[]; type?: NoteType; limit?: number; seriesId?: string } = {}) {
  let q = supabase.from("notes").select(CARD_SELECT).is("deleted_at", null);
  if (opts.ids) q = q.in("id", opts.ids.length ? opts.ids : ["00000000-0000-0000-0000-000000000000"]);
  if (opts.type) q = q.eq("note_type", opts.type);
  if (opts.seriesId) q = q.eq("series_id", opts.seriesId).order("series_position", { ascending: true, nullsFirst: false });
  q = q.order("updated_at", { ascending: false }).limit(opts.limit ?? 100);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []).map(toCard);
}

export interface DayActivity {
  date: string;
  total: number;
  sermon: number;
  study: number;
  created: number;
  updated: number;
}

export async function activityForRange(supabase: SupabaseClient, from: string, to: string) {
  const { data, error } = await supabase
    .from("activity_logs")
    .select("activity_date, activity_type, note_type")
    .gte("activity_date", from)
    .lte("activity_date", to)
    .limit(10000);
  if (error) throw new Error(error.message);
  const map = new Map<string, DayActivity>();
  for (const r of data ?? []) {
    const d = map.get(r.activity_date) ?? { date: r.activity_date, total: 0, sermon: 0, study: 0, created: 0, updated: 0 };
    d.total++;
    d[r.note_type as "sermon" | "study"]++;
    if (r.activity_type === "created") d.created++;
    else d.updated++;
    map.set(r.activity_date, d);
  }
  return map;
}

/** Topics referenced by notes for a set of note ids, with counts. */
export async function topicsForNotes(supabase: SupabaseClient, noteIds: string[]) {
  if (!noteIds.length) return [] as { id: string; name: string; count: number }[];
  const { data } = await supabase.from("note_topics").select("topic_id, topics(id, name)").in("note_id", noteIds);
  const m = new Map<string, { id: string; name: string; count: number }>();
  for (const r of data ?? []) {
    const t = (Array.isArray(r.topics) ? r.topics[0] : r.topics) as { id: string; name: string } | null;
    if (!t) continue;
    const e = m.get(t.id) ?? { ...t, count: 0 };
    e.count++;
    m.set(t.id, e);
  }
  return [...m.values()].sort((a, b) => b.count - a.count);
}

/** Scripture refs used by a set of notes, with counts. */
export async function scripturesForNotes(supabase: SupabaseClient, noteIds: string[]) {
  if (!noteIds.length) return [] as { key: string; count: number }[];
  const { data } = await supabase
    .from("note_scriptures")
    .select("note_id, source_type, scripture_references(ref_key)")
    .in("note_id", noteIds)
    .neq("source_type", "removed");
  const m = new Map<string, Set<string>>();
  for (const r of data ?? []) {
    const ref = (Array.isArray(r.scripture_references) ? r.scripture_references[0] : r.scripture_references) as { ref_key: string } | null;
    if (!ref) continue;
    const s = m.get(ref.ref_key) ?? new Set();
    s.add(r.note_id);
    m.set(ref.ref_key, s);
  }
  return [...m.entries()].map(([key, s]) => ({ key, count: s.size })).sort((a, b) => b.count - a.count);
}

export function localToday(tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC" }).format(new Date());
}
