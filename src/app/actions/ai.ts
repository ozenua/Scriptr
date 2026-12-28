"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import type { TopicSuggestions } from "@/lib/ai/schema";
import { normalise } from "@/lib/ai/verify";
import { addTopicToNote } from "./topics";

async function loadSuggestions(noteId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("ai_insights")
    .select("id, content")
    .eq("scope", "note_topics")
    .eq("target_id", noteId)
    .maybeSingle();
  return { supabase, row: data as { id: string; content: TopicSuggestions | null } | null };
}

/** Accept an AI-suggested topic: link it to the note (marked as AI-sourced) and drop the suggestion. */
export async function acceptSuggestedTopic(noteId: string, name: string) {
  const topic = await addTopicToNote(noteId, name, "ai");
  const { supabase, row } = await loadSuggestions(noteId);
  if (row?.content) {
    const content: TopicSuggestions = {
      ...row.content,
      topics: row.content.topics.filter((t) => normalise(t.name) !== normalise(name)),
    };
    await supabase.from("ai_insights").update({ content }).eq("id", row.id);
  }
  revalidatePath("/home");
  return topic;
}

/** Turn a suggestion down; it won't be suggested again for this note. */
export async function rejectSuggestedTopic(noteId: string, name: string) {
  const { supabase, row } = await loadSuggestions(noteId);
  if (!row?.content) return;
  const content: TopicSuggestions = {
    topics: row.content.topics.filter((t) => normalise(t.name) !== normalise(name)),
    rejected: [...new Set([...(row.content.rejected ?? []), name])].slice(-100),
  };
  await supabase.from("ai_insights").update({ content }).eq("id", row.id);
  revalidatePath("/home");
}

/** Settings → "Delete all AI insights" (PRD 16.6). Notes are untouched. */
export async function deleteAllInsights() {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("ai_insights").delete().eq("user_id", user.id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
