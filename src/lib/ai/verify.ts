/**
 * Checks the model's output against the source material before it's stored
 * (PRD 13.6): unknown passages and unknown sources are dropped, and a
 * statement is only shown as a quotation if it really is in the notes.
 */
import type { PromptInput } from "./prompt";
import type {
  SeriesSummary, SeriesSummaryOut, SourcedItem,
  TopicSuggestions, TopicSuggestionsOut,
} from "./schema";

/** Lowercase, unify quotes/dashes, collapse whitespace. */
export function normalise(s: string) {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201F\u2033]/g, '"')
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Removes internal ids ("S2", "R1, R3 and R5", "(see R4)") from prose. Ids belong
 * in the sources / ref_id fields; readers never see them.
 */
export function stripIds(s: string) {
  return s
    .replace(/,?\s*\(?(?:\b(?:referencing|citing|see|in|from|per|via|as in)\s+)?(?:\b[RS]\d+\b(?:\s*(?:,|;|and|&)\s*)*)+\)?/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}
const prose = (s: string) => stripIds(s.trim());

const stripQuotes = (s: string) => s.trim().replace(/^["'\u201C\u2018]+|["'\u201D\u2019]+$/g, "").trim();
const clean = (xs: string[]) => xs.map(prose).filter(Boolean);

export function isVerbatim(statement: string, corpus: string) {
  const q = normalise(stripQuotes(statement)).replace(/[.!?,;:]+$/, "");
  return q.length >= 8 && normalise(corpus).includes(q);
}

function refMap(input: PromptInput) {
  return new Map(input.refs.map((r) => [r.id, { key: r.key, label: r.label }]));
}
function sourceMap(input: PromptInput) {
  return new Map(input.sources.map((s) => [s.label, s.id]));
}
function mapSources(ids: string[], m: Map<string, string>) {
  return [...new Set(ids.map((i) => m.get(i.trim().toUpperCase())).filter((x): x is string => !!x))];
}

export function verifyTopicSuggestions(
  out: TopicSuggestionsOut,
  existing: { id: string; name: string }[],
  current: string[],
  rejected: string[],
): TopicSuggestions {
  const skip = new Set([...current, ...rejected].map((x) => normalise(x)));
  const byName = new Map(existing.map((t) => [normalise(t.name), t]));
  const topics: TopicSuggestions["topics"] = [];
  for (const t of out.topics) {
    const name = t.name.trim().replace(/\s+/g, " ").slice(0, 60);
    const k = normalise(name);
    if (!k || skip.has(k)) continue;
    skip.add(k);
    const match = byName.get(k);
    topics.push({ name: match?.name ?? name, reason: prose(t.reason), existingId: match?.id ?? null });
    if (topics.length === 4) break;
  }
  return { topics, rejected };
}

function sourced(items: { text: string; sources: string[] }[], m: Map<string, string>): SourcedItem[] {
  return items.map((i) => ({ text: prose(i.text), sources: mapSources(i.sources, m) })).filter((i) => i.text);
}

function sourcedScriptures(
  items: { ref_id: string; why: string; sources: string[] }[],
  refs: ReturnType<typeof refMap>,
  m: Map<string, string>,
) {
  const seen = new Set<string>();
  return items.flatMap((s) => {
    const r = refs.get(s.ref_id.trim().toUpperCase());
    if (!r || seen.has(r.key)) return [];
    seen.add(r.key);
    return [{ ...r, why: prose(s.why), sources: mapSources(s.sources, m) }];
  });
}

export function verifySeriesSummary(out: SeriesSummaryOut, input: PromptInput): SeriesSummary {
  const m = sourceMap(input);
  const refs = refMap(input);
  return {
    overview: { text: prose(out.overview), sources: mapSources(out.overview_sources, m) },
    main_teachings: sourced(out.main_teachings, m),
    recurring_themes: sourced(out.recurring_themes, m),
    key_scriptures: sourcedScriptures(out.key_scriptures, refs, m),
    lessons: sourced(out.lessons, m),
    relationships: sourced(out.relationships, m),
    reflection_questions: clean(out.reflection_questions),
    uncertainty: (out.uncertainty && prose(out.uncertainty)) || null,
  };
}

