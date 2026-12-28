"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";

type SeriesInput = { title: string; description?: string | null; start_date?: string | null; end_date?: string | null; cover_image?: string | null };

function clean(input: SeriesInput) {
  const title = input.title?.trim();
  if (!title) throw new Error("A series needs a title.");
  return {
    title: title.slice(0, 200),
    description: input.description?.trim() || null,
    start_date: input.start_date || null,
    end_date: input.end_date || null,
    cover_image: input.cover_image?.trim() || null,
  };
}

export async function createSeries(input: SeriesInput, opts: { redirectTo?: boolean } = {}) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("series").insert({ ...clean(input), user_id: user.id }).select("id, title").single();
  if (error) throw new Error(error.message);
  revalidatePath("/series");
  if (opts.redirectTo) redirect(`/series/${data.id}`);
  return data;
}

export async function updateSeries(id: string, input: SeriesInput) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("series").update(clean(input)).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/series/${id}`);
  revalidatePath("/series");
}

/** Deleting a series keeps its sermons (FK is ON DELETE SET NULL). */
export async function deleteSeries(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("notes").update({ series_position: null }).eq("series_id", id);
  const { error } = await supabase.from("series").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/series");
  redirect("/series");
}

export async function reorderSeries(id: string, noteIds: string[]) {
  const { supabase } = await requireUser();
  await Promise.all(
    noteIds.map((noteId, i) => supabase.from("notes").update({ series_position: i + 1 }).eq("id", noteId).eq("series_id", id)),
  );
  revalidatePath(`/series/${id}`);
}

export async function addNotesToSeries(id: string, noteIds: string[]) {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("notes")
    .select("series_position")
    .eq("series_id", id)
    .order("series_position", { ascending: false, nullsFirst: false })
    .limit(1);
  let pos = data?.[0]?.series_position ?? 0;
  for (const noteId of noteIds) {
    pos += 1;
    await supabase.from("notes").update({ series_id: id, series_position: pos }).eq("id", noteId);
  }
  revalidatePath(`/series/${id}`);
}

export async function removeNoteFromSeries(id: string, noteId: string) {
  const { supabase } = await requireUser();
  await supabase.from("notes").update({ series_id: null, series_position: null }).eq("id", noteId).eq("series_id", id);
  revalidatePath(`/series/${id}`);
}

export async function touchSeries(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("series").update({ last_accessed_at: new Date().toISOString() }).eq("id", id);
}
