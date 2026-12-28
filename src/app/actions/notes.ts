"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import type { NoteType } from "@/lib/types";
import { ensureRefs, getNoteScriptures } from "@/lib/notes/scan";
import { deleteRecordingFiles } from "@/lib/audio/storage";
import { parseRefKey, parseSingleRef, refKey } from "@/lib/scripture/parse";

export async function createNote(type: NoteType, opts: { seriesId?: string; date?: string; record?: boolean } = {}) {
  const { supabase, user } = await requireUser();
  const { data: prefs } = await supabase.from("user_preferences").select("timezone").eq("user_id", user.id).maybeSingle();
  const today =
    opts.date ??
    new Intl.DateTimeFormat("en-CA", { timeZone: prefs?.timezone || "UTC" }).format(new Date());

  let position: number | null = null;
  if (opts.seriesId) {
    const { count } = await supabase.from("notes").select("id", { count: "exact", head: true }).eq("series_id", opts.seriesId);
    position = (count ?? 0) + 1;
  }
  const { data, error } = await supabase
    .from("notes")
    .insert({
      user_id: user.id,
      note_type: type === "study" ? "study" : "sermon",
      note_date: today,
      series_id: type === "sermon" ? (opts.seriesId ?? null) : null,
      series_position: position,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  redirect(`/notes/${data.id}${opts.record ? "?record=1" : ""}`);
}

export async function trashNote(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("notes").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function restoreNote(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("notes").update({ deleted_at: null }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function deleteNoteForever(id: string) {
  const { supabase } = await requireUser();
  const { data: n } = await supabase.from("notes").select("id").eq("id", id).not("deleted_at", "is", null).maybeSingle();
  if (n) await deleteRecordingFiles(supabase, { noteIds: [id] }); // audio files don't cascade with the row
  const { error } = await supabase.from("notes").delete().eq("id", id).not("deleted_at", "is", null);
  if (error) throw new Error(error.message);
  revalidatePath("/trash");
}

export async function emptyTrash() {
  const { supabase } = await requireUser();
  const { data: trashed } = await supabase.from("notes").select("id").not("deleted_at", "is", null);
  await deleteRecordingFiles(supabase, { noteIds: (trashed ?? []).map((n) => n.id) });
  const { error } = await supabase.from("notes").delete().not("deleted_at", "is", null);
  if (error) throw new Error(error.message);
  revalidatePath("/trash");
}

export async function setNoteSeries(noteId: string, seriesId: string | null) {
  const { supabase } = await requireUser();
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
  revalidatePath("/series", "layout");
}

/* ---------- Scripture corrections (PRD 8.7) ---------- */

export async function addNoteScripture(noteId: string, input: string) {
  const { supabase, user } = await requireUser();
  const ref = parseRefKey(input) ?? parseSingleRef(input);
  if (!ref) return { error: `“${input}” isn't a reference we recognise. Try a format like John 3:16 or Psalm 23.` };
  const key = refKey(ref);
  const ids = await ensureRefs(supabase, user.id, [{ key, ref }]);
  const { error } = await supabase
    .from("note_scriptures")
    .upsert(
      { user_id: user.id, note_id: noteId, scripture_reference_id: ids.get(key), source_type: "manual", source_position: null },
      { onConflict: "note_id,scripture_reference_id" },
    );
  if (error) return { error: error.message };
  return { scriptures: await getNoteScriptures(supabase, noteId) };
}

/** Removing an auto-detected ref marks it `removed` so the next scan won't re-add it. */
export async function removeNoteScripture(noteId: string, rowId: string) {
  const { supabase } = await requireUser();
  const { data: row } = await supabase.from("note_scriptures").select("source_type").eq("id", rowId).maybeSingle();
  if (row?.source_type === "manual") await supabase.from("note_scriptures").delete().eq("id", rowId);
  else await supabase.from("note_scriptures").update({ source_type: "removed" }).eq("id", rowId);
  return { scriptures: await getNoteScriptures(supabase, noteId) };
}

export async function restoreNoteScripture(noteId: string, rowId: string) {
  const { supabase } = await requireUser();
  await supabase.from("note_scriptures").update({ source_type: "auto" }).eq("id", rowId);
  return { scriptures: await getNoteScriptures(supabase, noteId) };
}

/** Replace a detection with the user's corrected reference. */
export async function correctNoteScripture(noteId: string, rowId: string, input: string) {
  const res = await addNoteScripture(noteId, input);
  if ("error" in res) return res;
  return removeNoteScripture(noteId, rowId);
}
