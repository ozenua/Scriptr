"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

const norm = (s: string) => s.trim().replace(/\s+/g, " ").slice(0, 80);

/** Find an existing topic case-insensitively before creating one (PRD 10.2). */
async function findOrCreateTopic(name: string) {
  const { supabase, user } = await requireUser();
  const n = norm(name);
  if (!n) throw new Error("Topic name is empty.");
  const { data: existing } = await supabase.from("topics").select("id, name").ilike("name", n.replace(/[%_]/g, "\\$&")).maybeSingle();
  if (existing) return existing;
  const { data, error } = await supabase.from("topics").insert({ name: n, user_id: user.id }).select("id, name").single();
  if (error) throw new Error(error.message);
  return data;
}

/** Tags belong to study notes only; sermons are organised by title and series. */
export async function addTopicToNote(noteId: string, name: string, source: "manual" | "ai" = "manual") {
  const { supabase, user } = await requireUser();
  const { data: note } = await supabase.from("notes").select("note_type").eq("id", noteId).maybeSingle();
  if (note?.note_type !== "study") throw new Error("Tags are only for study notes.");
  const topic = await findOrCreateTopic(name);
  await supabase
    .from("note_topics")
    .upsert({ user_id: user.id, note_id: noteId, topic_id: topic.id, source_type: source }, { onConflict: "note_id,topic_id" });
  revalidatePath("/notes");
  return topic;
}

export async function removeTopicFromNote(noteId: string, topicId: string) {
  const { supabase } = await requireUser();
  await supabase.from("note_topics").delete().eq("note_id", noteId).eq("topic_id", topicId);
  revalidatePath("/notes");
}
