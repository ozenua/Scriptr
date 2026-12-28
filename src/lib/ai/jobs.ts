import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatRef, parseRefKey } from "@/lib/scripture/parse";
import { AI_MODEL, AiError, generate } from "./claude";
import {
  buildInput, seriesSummaryPrompt, topicSuggestionsPrompt, topicSummaryPrompt,
  type PromptInput, type SourceNote,
} from "./prompt";
import { SeriesSummaryOut, TopicSuggestionsOut, TopicSummaryOut, type Insight, type InsightScope, type NoteSummary, type TopicSuggestions } from "./schema";
import { summarizeText } from "./free-providers";
import { SummarizeError, parseBullets } from "./summarizer";
import { verifySeriesSummary, verifyTopicSuggestions, verifyTopicSummary } from "./verify";

export const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 40);
/** A "running" row older than this is treated as abandoned (server restart, crash). */
const STALE_RUN_MS = 5 * 60_000;
/** Automatic runs for the same target wait at least this long after the last one. */
const AUTO_COOLDOWN_MS = 10 * 60_000;
const MIN_CHARS: Record<InsightScope, number> = { note_summary: 200, note_topics: 80, series: 80, topic: 80 };

export const INSIGHT_COLUMNS = "id, scope, target_id, status, content, source_note_ids, source_hash, model, error, auto, started_at, finished_at";

export class InsightError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

interface Gathered {
  input: PromptInput;
  hash: string;
  prompt: (existing: Insight | null) => string;
  extra?: { existing: { id: string; name: string }[]; current: string[] };
}

const NOTE_COLS = "id, title, note_type, note_date, minister_name, content_text, series:series_id(title)";

type NoteRow = {
  id: string; title: string; note_type: "sermon" | "study"; note_date: string; minister_name: string | null;
  content_text: string; series: { title: string } | { title: string }[] | null;
};

async function refsFor(supabase: SupabaseClient, noteIds: string[]) {
  const by = new Map<string, { key: string; label: string }[]>();
  if (!noteIds.length) return by;
  const { data, error } = await supabase
    .from("note_scriptures")
    .select("note_id, source_type, source_position, scripture_references(ref_key)")
    .in("note_id", noteIds)
    .neq("source_type", "removed")
    .order("source_position", { ascending: true, nullsFirst: false });
  if (error) throw error;
  for (const r of data ?? []) {
    const ref = (Array.isArray(r.scripture_references) ? r.scripture_references[0] : r.scripture_references) as { ref_key: string } | null;
    const parsed = ref && parseRefKey(ref.ref_key);
    if (!parsed) continue;
    const list = by.get(r.note_id) ?? [];
    if (!list.some((x) => x.key === ref.ref_key)) list.push({ key: ref.ref_key, label: formatRef(parsed) });
    by.set(r.note_id, list);
  }
  return by;
}

function toSource(n: NoteRow, refs: Map<string, { key: string; label: string }[]>): SourceNote {
  const series = Array.isArray(n.series) ? n.series[0] : n.series;
  return {
    id: n.id, title: n.title, type: n.note_type, date: n.note_date, minister: n.minister_name,
    series: series?.title ?? null, text: n.content_text ?? "", refs: refs.get(n.id) ?? [],
  };
}

function hashOf(scope: InsightScope, input: PromptInput, extra: unknown = null) {
  const body = JSON.stringify({ scope, v: 1, s: input.sources.map((s) => [s.id, s.title, s.text, s.refs.map((r) => r.key), s.minister, s.series]), extra });
  return createHash("sha256").update(body).digest("hex").slice(0, 32);
}

async function gather(supabase: SupabaseClient, scope: InsightScope, targetId: string): Promise<Gathered> {
  if (scope === "note_summary" || scope === "note_topics") {
    const { data: note } = await supabase.from("notes").select(NOTE_COLS).eq("id", targetId).is("deleted_at", null).maybeSingle();
    if (!note) throw new InsightError("Note not found.", 404);
    const refs = await refsFor(supabase, [note.id]);
    const input = buildInput([toSource(note as NoteRow, refs)]);
    if ((input.sources[0].text.trim().length) < MIN_CHARS[scope])
      throw new InsightError(scope === "note_summary" ? "Write a little more before summarising this note." : "Write a little more before asking for topic suggestions.");
    if (scope === "note_summary") {
      // The free chain gets the whole note (Gemini takes up to 2M characters), not the capped prompt copy.
      const n = note as NoteRow;
      const text = [n.title?.trim(), n.content_text ?? ""].filter(Boolean).join("\n\n");
      return { input, hash: hashOf(scope, input), prompt: () => text };
    }

    const [{ data: all }, { data: mine }] = await Promise.all([
      supabase.from("topics").select("id, name").order("name"),
      supabase.from("note_topics").select("topics(name)").eq("note_id", targetId),
    ]);
    const existing = (all ?? []) as { id: string; name: string }[];
    const current = (mine ?? [])
      .map((r) => (Array.isArray(r.topics) ? r.topics[0] : r.topics) as { name: string } | null)
      .filter((t): t is { name: string } => !!t)
      .map((t) => t.name);
    return {
      input,
      hash: hashOf(scope, input, current),
      extra: { existing, current },
      prompt: (prev) => topicSuggestionsPrompt(input, existing.slice(0, 200).map((t) => t.name), current, rejectedOf(prev)),
    };
  }

  if (scope === "series") {
    const { data: s } = await supabase.from("series").select("id, title, description").eq("id", targetId).maybeSingle();
    if (!s) throw new InsightError("Series not found.", 404);
    const { data: notes } = await supabase
      .from("notes").select(NOTE_COLS).eq("series_id", targetId).is("deleted_at", null)
      .order("series_position", { ascending: true, nullsFirst: false }).order("note_date");
    const rows = ((notes ?? []) as NoteRow[]).filter((n) => (n.content_text ?? "").trim());
    if (!rows.length || rows.reduce((a, n) => a + n.content_text.length, 0) < MIN_CHARS.series)
      throw new InsightError("Add notes to the sermons in this series first.");
    const refs = await refsFor(supabase, rows.map((n) => n.id));
    const input = buildInput(rows.map((n) => toSource(n, refs)));
    return { input, hash: hashOf(scope, input, [s.title, s.description]), prompt: () => seriesSummaryPrompt(input, s.title, s.description) };
  }

  const { data: t } = await supabase.from("topics").select("id, name, description").eq("id", targetId).maybeSingle();
  if (!t) throw new InsightError("Topic not found.", 404);
  const { data: links } = await supabase.from("note_topics").select("note_id").eq("topic_id", targetId);
  const ids = (links ?? []).map((l) => l.note_id);
  const { data: notes } = ids.length
    ? await supabase.from("notes").select(NOTE_COLS).in("id", ids).is("deleted_at", null).order("note_date", { ascending: false })
    : { data: [] };
  const rows = ((notes ?? []) as NoteRow[]).filter((n) => (n.content_text ?? "").trim());
  if (!rows.length || rows.reduce((a, n) => a + n.content_text.length, 0) < MIN_CHARS.topic)
    throw new InsightError("Tag some notes with this topic first.");
  const refs = await refsFor(supabase, rows.map((n) => n.id));
  // Most recent notes first, so the size cap keeps the newest; then present oldest first.
  const input = buildInput(rows.map((n) => toSource(n, refs)));
  input.sources.reverse().forEach((s, i) => (s.label = `S${i + 1}`));
  return { input, hash: hashOf(scope, input, [t.name, t.description]), prompt: () => topicSummaryPrompt(input, t.name, t.description) };
}

function rejectedOf(prev: Insight | null) {
  return prev?.scope === "note_topics" ? ((prev.content as TopicSuggestions | null)?.rejected ?? []) : [];
}

export async function getInsight(supabase: SupabaseClient, scope: InsightScope, targetId: string) {
  const { data } = await supabase.from("ai_insights").select(INSIGHT_COLUMNS).eq("scope", scope).eq("target_id", targetId).maybeSingle();
  return (data as Insight | null) ?? null;
}

/** Whether the stored insight was built from the notes as they are now. */
export async function isStale(supabase: SupabaseClient, insight: Insight) {
  try {
    const g = await gather(supabase, insight.scope, insight.target_id);
    return g.hash !== insight.source_hash;
  } catch {
    return false;
  }
}

/**
 * Marks an insight as running and returns a function that does the work.
 * Returns `run: null` when nothing needs doing (already running, or an
 * automatic run that isn't due).
 */
export async function startInsight(
  supabase: SupabaseClient,
  userId: string,
  scope: InsightScope,
  targetId: string,
  { auto = false }: { auto?: boolean } = {},
): Promise<{ insight: Insight | null; run: (() => Promise<void>) | null }> {
  const existing = await getInsight(supabase, scope, targetId);
  if (existing?.status === "running" && Date.now() - Date.parse(existing.started_at) < STALE_RUN_MS)
    return { insight: existing, run: null };

  let g: Gathered;
  try {
    g = await gather(supabase, scope, targetId);
  } catch (e) {
    if (auto && e instanceof InsightError) return { insight: existing, run: null };
    throw e;
  }

  if (auto) {
    if (existing?.status === "failed") return { insight: existing, run: null }; // retries are the user's call
    if (existing && existing.source_hash === g.hash) return { insight: existing, run: null };
    if (existing?.finished_at && Date.now() - Date.parse(existing.finished_at) < AUTO_COOLDOWN_MS) return { insight: existing, run: null };
  }

  const since = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
  const { count } = await supabase.from("ai_runs").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((count ?? 0) >= DAILY_LIMIT) {
    if (auto) return { insight: existing, run: null };
    throw new InsightError(`You've reached today's limit of ${DAILY_LIMIT} AI requests. It resets over the next 24 hours.`, 429);
  }

  const now = new Date().toISOString();
  const { data: row, error } = await supabase
    .from("ai_insights")
    .upsert(
      { user_id: userId, scope, target_id: targetId, status: "running", error: null, auto, started_at: now, finished_at: null },
      { onConflict: "user_id,scope,target_id" },
    )
    .select(INSIGHT_COLUMNS)
    .single();
  if (error) throw new InsightError(error.message, 500);
  await supabase.from("ai_runs").insert({ user_id: userId, scope, target_id: targetId });

  const run = async () => {
    try {
      const prompt = g.prompt(existing);
      let content: unknown;
      let model = AI_MODEL;
      if (scope === "note_summary") {
        const r = await summarizeText(prompt);
        content = { bullets: parseBullets(r.summary).slice(0, 5) } satisfies NoteSummary;
        model = r.provider;
      } else if (scope === "note_topics") {
        const r = await generate(TopicSuggestionsOut, prompt, { effort: "low", maxTokens: 4000 });
        content = verifyTopicSuggestions(r.data, g.extra!.existing, g.extra!.current, rejectedOf(existing));
        model = r.model;
      } else if (scope === "series") {
        const r = await generate(SeriesSummaryOut, prompt);
        content = verifySeriesSummary(r.data, g.input);
        model = r.model;
      } else {
        const r = await generate(TopicSummaryOut, prompt);
        content = verifyTopicSummary(r.data, g.input);
        model = r.model;
      }
      await supabase
        .from("ai_insights")
        .update({
          status: "ready", content, model, error: null, finished_at: new Date().toISOString(),
          source_note_ids: g.input.sources.map((s) => s.id), source_hash: g.hash,
        })
        .eq("id", row.id);
    } catch (e) {
      const message = e instanceof AiError || e instanceof SummarizeError ? e.message : "Something went wrong while generating. Try again.";
      if (!(e instanceof AiError || e instanceof SummarizeError)) console.error("[ai] insight failed", scope, targetId, e);
      // The previous result (if any) is kept, so a failed regenerate doesn't lose it.
      await supabase.from("ai_insights").update({ status: "failed", error: message, finished_at: new Date().toISOString() }).eq("id", row.id);
    }
  };
  return { insight: row as Insight, run };
}
