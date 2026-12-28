"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";

const norm = (s: string) => s.trim().replace(/\s+/g, " ").slice(0, 80);

/** Find an existing topic case-insensitively before creating one (PRD 10.2). */
export async function findOrCreateTopic(name: string) {
  const { supabase, user } = await requireUser();
  const n = norm(name);
  if (!n) throw new Error("Topic name is empty.");
  const { data: existing } = await supabase.from("topics").select("id, name").ilike("name", n.replace(/[%_]/g, "\\$&")).maybeSingle();
  if (existing) return existing;
  const { data, error } = await supabase.from("topics").insert({ name: n, user_id: user.id }).select("id, name").single();
  if (error) throw new Error(error.message);
  return data;
}

export async function addTopicToNote(noteId: string, name: string, source: "manual" | "ai" = "manual") {
  const { supabase, user } = await requireUser();
  const topic = await findOrCreateTopic(name);
  await supabase
    .from("note_topics")
    .upsert({ user_id: user.id, note_id: noteId, topic_id: topic.id, source_type: source }, { onConflict: "note_id,topic_id" });
  revalidatePath("/topics");
  return topic;
}

export async function removeTopicFromNote(noteId: string, topicId: string) {
  const { supabase } = await requireUser();
  await supabase.from("note_topics").delete().eq("note_id", noteId).eq("topic_id", topicId);
  revalidatePath("/topics");
}

export async function createTopic(name: string) {
  const t = await findOrCreateTopic(name);
  revalidatePath("/topics");
  return t;
}

export async function updateTopic(id: string, input: { name: string; description?: string | null }) {
  const { supabase } = await requireUser();
  const name = norm(input.name);
  if (!name) throw new Error("Topic name is empty.");
  const { data: clash } = await supabase.from("topics").select("id").ilike("name", name.replace(/[%_]/g, "\\$&")).neq("id", id).maybeSingle();
  if (clash) return { error: `You already have a topic called “${name}”. Merge them instead.`, clashId: clash.id as string };
  const { error } = await supabase.from("topics").update({ name, description: input.description?.trim() || null }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath(`/topics/${id}`);
  revalidatePath("/topics");
  return { ok: true };
}

export async function mergeTopics(sourceId: string, targetId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("merge_topics", { source: sourceId, target: targetId });
  if (error) throw new Error(error.message);
  revalidatePath("/topics");
  redirect(`/topics/${targetId}`);
}

/** Deleting a topic never deletes notes. */
export async function deleteTopic(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("topics").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/topics");
  redirect("/topics");
}
