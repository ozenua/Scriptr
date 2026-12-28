import { z } from "zod";

/**
 * What Claude is asked to return (structured outputs). Ids like "S1" (source
 * note) and "R1" (scripture) refer to lists in the prompt; verify.ts maps them
 * back to real notes and passages and drops anything that doesn't resolve.
 */

const Sourced = z.object({ text: z.string(), sources: z.array(z.string()) });
const ScriptureUse = z.object({ ref_id: z.string(), why: z.string() });
const SourcedScripture = ScriptureUse.extend({ sources: z.array(z.string()) });

export const TopicSuggestionsOut = z.object({
  topics: z.array(z.object({ name: z.string(), reason: z.string() })),
});

export const SeriesSummaryOut = z.object({
  overview: z.string(),
  overview_sources: z.array(z.string()),
  main_teachings: z.array(Sourced),
  recurring_themes: z.array(Sourced),
  key_scriptures: z.array(SourcedScripture),
  lessons: z.array(Sourced),
  relationships: z.array(Sourced),
  reflection_questions: z.array(z.string()),
  uncertainty: z.string().nullable(),
});

export const TopicSummaryOut = z.object({
  overview: z.string(),
  overview_sources: z.array(z.string()),
  teachings: z.array(Sourced),
  scriptures: z.array(SourcedScripture),
  reflection_questions: z.array(z.string()),
  uncertainty: z.string().nullable(),
});

export type TopicSuggestionsOut = z.infer<typeof TopicSuggestionsOut>;
export type SeriesSummaryOut = z.infer<typeof SeriesSummaryOut>;
export type TopicSummaryOut = z.infer<typeof TopicSummaryOut>;

/* ---------- What is stored in ai_insights.content, after verification ---------- */

export interface ScriptureRefOut {
  key: string; // canonical ref key, e.g. ROM.8.1-ROM.8.4
  label: string; // "Romans 8:1–4"
}
export interface SourcedItem {
  text: string;
  sources: string[]; // note ids
}

/** Note summary: 3–5 bullet points from the free provider chain (see summarizer.ts). */
export interface NoteSummary {
  bullets: string[];
}

export interface TopicSuggestions {
  topics: { name: string; reason: string; existingId: string | null }[];
  /** Names the user turned down for this note; never suggested again. */
  rejected: string[];
}

export interface SeriesSummary {
  overview: SourcedItem;
  main_teachings: SourcedItem[];
  recurring_themes: SourcedItem[];
  key_scriptures: (ScriptureRefOut & { why: string; sources: string[] })[];
  lessons: SourcedItem[];
  relationships: SourcedItem[];
  reflection_questions: string[];
  uncertainty: string | null;
}

export interface TopicSummary {
  overview: SourcedItem;
  teachings: SourcedItem[];
  scriptures: (ScriptureRefOut & { why: string; sources: string[] })[];
  reflection_questions: string[];
  uncertainty: string | null;
}

export type InsightScope = "note_summary" | "note_topics" | "series" | "topic";

export interface Insight<C = unknown> {
  id: string;
  scope: InsightScope;
  target_id: string;
  status: "running" | "ready" | "failed";
  content: C | null;
  source_note_ids: string[];
  source_hash: string | null;
  model: string | null;
  error: string | null;
  auto: boolean;
  started_at: string;
  finished_at: string | null;
}
