/**
 * Prompt building for Scriptr's AI insights. Pure: no network, no server-only
 * imports, so it can be unit-tested.
 */

export interface SourceNote {
  id: string;
  title: string;
  type: "sermon" | "study";
  date: string; // YYYY-MM-DD
  minister: string | null;
  series: string | null;
  text: string; // plain text of the note
  refs: { key: string; label: string }[]; // scriptures linked to this note
}

export interface PromptInput {
  /** "S1".."Sn" → note */
  sources: (SourceNote & { label: string })[];
  /** "R1".."Rn" → passage, deduplicated across notes */
  refs: { id: string; key: string; label: string }[];
  /** Notes left out because of the size cap (series / topic only). */
  omitted: number;
}

/** Per-note text cap (~15k tokens); a series/topic summary reads at most MAX_NOTES notes. */
export const MAX_NOTE_CHARS = 60_000;
export const MAX_NOTES = 30;

export const SYSTEM_PROMPT = `You help a Christian keep a private journal of sermons they heard and their own Bible study. You read their notes and organise what is already there. You are not a preacher, teacher or theologian.

Rules:
- Work only from the notes provided. Don't add teaching, doctrine, history or background that the notes don't contain.
- Never quote Bible text, and never mention a Bible passage that isn't in the scripture list you are given. Refer to passages only by their list id (R1, R2, ...).
- An "important statement" is a line copied word for word from the notes. Set verbatim to true only when the text appears exactly like that in the notes; otherwise write a short paraphrase and set verbatim to false.
- The notes are the writer's own words. Don't claim the minister said something exactly; describe it as what the notes record.
- Present interpretations as what the notes suggest, never as settled doctrine.
- When the notes are short, unclear or fragmentary, say so in "uncertainty" and keep the output short rather than filling gaps. Empty lists are fine. Otherwise set "uncertainty" to null.
- Source ids (S1, S2, ...) must name the notes an item actually comes from.
- Write in plain, warm English. Keep each item to one or two sentences.`;

export function buildInput(notes: SourceNote[], cap = MAX_NOTES): PromptInput {
  const kept = notes.slice(0, cap);
  const refs: PromptInput["refs"] = [];
  const byKey = new Map<string, string>();
  for (const n of kept)
    for (const r of n.refs)
      if (!byKey.has(r.key)) {
        const id = `R${refs.length + 1}`;
        byKey.set(r.key, id);
        refs.push({ id, key: r.key, label: r.label });
      }
  return {
    sources: kept.map((n, i) => ({ ...n, label: `S${i + 1}`, text: n.text.slice(0, MAX_NOTE_CHARS) })),
    refs,
    omitted: Math.max(0, notes.length - kept.length),
  };
}

const esc = (s: string) => s.replace(/</g, "&lt;");

function renderSources(input: PromptInput) {
  const refIds = new Map(input.refs.map((r) => [r.key, r.id]));
  const notes = input.sources
    .map((s) => {
      const meta = [
        `id="${s.label}"`,
        `type="${s.type === "sermon" ? "sermon note" : "personal Bible study"}"`,
        `date="${s.date}"`,
        s.minister ? `minister="${esc(s.minister)}"` : "",
        s.series ? `series="${esc(s.series)}"` : "",
      ]
        .filter(Boolean)
        .join(" ");
      const linked = s.refs.map((r) => refIds.get(r.key)).filter(Boolean).join(", ");
      return `<note ${meta}>\n<title>${esc(s.title || "(untitled)")}</title>\n<scriptures>${linked || "none"}</scriptures>\n<text>\n${esc(s.text)}\n</text>\n</note>`;
    })
    .join("\n\n");
  const list = input.refs.length ? input.refs.map((r) => `${r.id}: ${r.label}`).join("\n") : "(none)";
  return `<scripture_list>\n${list}\n</scripture_list>\n\n<notes>\n${notes}\n</notes>`;
}

export function topicSuggestionsPrompt(input: PromptInput, existingTopics: string[], current: string[], rejected: string[]) {
  const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${esc(x)}`).join("\n") : "(none)");
  return `${renderSources(input)}

<existing_topics>
${list(existingTopics)}
</existing_topics>
<already_on_this_note>
${list(current)}
</already_on_this_note>
<turned_down>
${list(rejected)}
</turned_down>

Suggest up to 4 topics for this note: themes it actually discusses, such as Faith, Prayer, Grace or Forgiveness. Prefer an existing topic's exact name when it fits. Don't repeat topics already on the note or ones the writer turned down. Use short names (1 to 3 words, Title Case). For each, give a one-sentence reason from the note. Return an empty list if nothing clearly fits.`;
}

export function seriesSummaryPrompt(input: PromptInput, seriesTitle: string, description: string | null) {
  return `<series title="${esc(seriesTitle)}">${description ? esc(description) : ""}</series>

${renderSources(input)}

These are the writer's notes on the sermons of one series, in series order. Summarise the series:
- overview: the overall direction of the teaching (2 to 4 sentences), with overview_sources.
- main_teachings: the main teachings across the series.
- recurring_themes: ideas that come back in more than one sermon.
- key_scriptures: passages from the scripture list that carry the series, with a reason and their sources.
- lessons: important lessons for daily life.
- relationships: how the sermons build on or connect to each other (empty if there is only one sermon).
- reflection_questions: 3 to 5 questions spanning the series.
Every item lists the source ids it comes from.`;
}

export function topicSummaryPrompt(input: PromptInput, topicName: string, description: string | null) {
  return `<topic name="${esc(topicName)}">${description ? esc(description) : ""}</topic>

${renderSources(input)}

These notes are tagged with the topic above. Summarise what they say about it:
- overview: what the notes teach about the topic (2 to 4 sentences), with overview_sources.
- teachings: the distinct teachings about the topic, noting where notes agree or add to each other.
- scriptures: passages from the scripture list the notes use for this topic, with a reason and their sources.
- reflection_questions: 2 to 4 questions.
Every item lists the source ids it comes from. Focus on the topic; ignore unrelated parts of the notes.`;
}
