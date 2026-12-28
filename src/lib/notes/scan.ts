import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { findScriptureRefs, parseRefKey, uniqueRefs, type ScriptureRef } from "@/lib/scripture/parse";
import type { NoteScripture } from "@/lib/types";

type Row = NoteScripture;

export async function ensureRefs(supabase: SupabaseClient, userId: string, refs: { key: string; ref: ScriptureRef }[]) {
  if (!refs.length) return new Map<string, string>();
  const { data, error } = await supabase
    .from("scripture_references")
    .upsert(
      refs.map(({ key, ref }) => ({
        user_id: userId,
        ref_key: key,
        book: ref.book,
        chapter: ref.chapter,
        start_verse: ref.verse,
        end_chapter: ref.endChapter,
        end_verse: ref.endVerse,
      })),
      { onConflict: "user_id,ref_key" },
    )
    .select("id, ref_key");
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.ref_key as string, r.id as string]));
}

export async function getNoteScriptures(supabase: SupabaseClient, noteId: string): Promise<Row[]> {
  const { data, error } = await supabase
    .from("note_scriptures")
    .select("id, source_type, source_position, scripture_reference_id, scripture_references(ref_key)")
    .eq("note_id", noteId)
    .order("source_position", { ascending: true, nullsFirst: false });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    source_type: r.source_type,
    source_position: r.source_position,
    scripture_reference_id: r.scripture_reference_id,
    // @ts-expect-error nested select typing
    ref_key: r.scripture_references?.ref_key ?? r.scripture_references?.[0]?.ref_key,
  }));
}

/**
 * Full-content scan (PRD 8.3 stage two). Detected refs become `auto` rows;
 * `manual` and `removed` rows are the user's corrections and are never
 * overwritten, so they persist through every rescan (PRD 8.7).
 */
export async function syncNoteScriptures(supabase: SupabaseClient, userId: string, noteId: string, text: string) {
  const found = uniqueRefs(findScriptureRefs(text));
  const existing = await getNoteScriptures(supabase, noteId);
  const byKey = new Map(existing.map((r) => [r.ref_key, r]));
  const ids = await ensureRefs(supabase, userId, found);

  const inserts: object[] = [];
  const foundKeys = new Set<string>();
  for (const f of found) {
    foundKeys.add(f.key);
    const ex = byKey.get(f.key);
    if (!ex) {
      inserts.push({
        user_id: userId,
        note_id: noteId,
        scripture_reference_id: ids.get(f.key),
        source_type: "auto",
        source_position: f.position,
      });
    } else if (ex.source_type === "auto") {
      await supabase.from("note_scriptures").update({ source_position: f.position }).eq("id", ex.id);
    }
  }
  if (inserts.length) {
    const { error } = await supabase.from("note_scriptures").upsert(inserts, { onConflict: "note_id,scripture_reference_id", ignoreDuplicates: true });
    if (error) throw error;
  }
  const stale = existing.filter((r) => r.source_type === "auto" && !foundKeys.has(r.ref_key)).map((r) => r.id);
  if (stale.length) await supabase.from("note_scriptures").delete().in("id", stale);

  return getNoteScriptures(supabase, noteId);
}

export function validKey(key: string) {
  return parseRefKey(key) !== null;
}
