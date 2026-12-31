import { createHash } from "node:crypto";

/**
 * Zero-cost text summarisation over a chain of free-tier, OpenAI-compatible
 * providers. This file holds the provider-independent logic (cleaning,
 * caching, eligibility, fallback) so it can be tested with fake providers;
 * free-providers.ts wires up the real ones.
 */

export const SUMMARY_SYSTEM_PROMPT =
  "Summarize the user's text into 3 to 5 clear bullet points. Start each bullet with \"- \". " +
  "Output only the bullets: no introduction, heading or closing line. " +
  "Use only what the text says; don't add Bible quotations or passages that aren't in it.";

export interface SummaryProvider {
  /** Shown in logs and stored with the result, e.g. "gemini-2.5-flash-lite". */
  name: string;
  /** Longest cleaned input (in characters) this provider may be given. */
  maxChars: number;
  /** False when its credentials aren't configured; it's skipped. */
  enabled: boolean;
  complete(system: string, text: string, opts?: CompleteOptions): Promise<string>;
}

export interface CompleteOptions {
  /** Longest reply, in tokens. Summaries default to 500. */
  maxTokens?: number;
  /** Ask the provider for a JSON object, where it supports that. */
  json?: boolean;
}

export interface SummaryResult {
  summary: string;
  provider: string;
  cached: boolean;
}

export class SummarizeError extends Error {
  constructor(message: string, public status = 503) {
    super(message);
  }
}

/** Unicode-normalise, unify line endings, collapse runs of spaces and blank lines, trim. */
export function cleanText(input: string) {
  return input
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\t\f\v\u00A0\u2000-\u200B\u202F\u205F\u3000 ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const hashText = (s: string) => createHash("sha256").update(s).digest("hex");

/** Split a model's bullet list into items, dropping markers and any stray intro/outro line. */
export function parseBullets(summary: string): string[] {
  const lines = summary.split("\n").map((l) => l.trim()).filter(Boolean);
  const bullets = lines
    .filter((l) => /^([-*•‣–]|\d+[.)])\s+/.test(l))
    .map((l) => l.replace(/^([-*•‣–]|\d+[.)])\s+/, "").replace(/^\*\*(.+?):?\*\*:?\s*/, "$1: ").trim())
    .filter(Boolean);
  return bullets.length ? bullets : lines;
}

type Log = Pick<Console, "warn">;

export function createSummarizer(
  providers: SummaryProvider[],
  { cache = new Map<string, string>(), cacheLimit = 500, log = console as Log } = {},
) {
  const hits = new Map<string, string>(); // hash -> provider that produced it

  return async function summarize(text: string): Promise<SummaryResult> {
    const cleaned = cleanText(text);
    if (!cleaned) throw new SummarizeError("There's no text to summarise.", 400);

    const key = hashText(cleaned);
    const cachedSummary = cache.get(key);
    if (cachedSummary !== undefined) {
      // Refresh recency so frequently used summaries stay cached.
      cache.delete(key);
      cache.set(key, cachedSummary);
      return { summary: cachedSummary, provider: hits.get(key) ?? "cache", cached: true };
    }

    const eligible = providers.filter((p) => p.enabled && cleaned.length <= p.maxChars);
    if (!eligible.length) {
      const longest = Math.max(0, ...providers.filter((p) => p.enabled).map((p) => p.maxChars));
      throw new SummarizeError(
        longest && cleaned.length > longest
          ? "This text is too long to summarise. Try a shorter section."
          : "Summaries aren't set up on this server yet.",
        longest ? 413 : 503,
      );
    }

    for (const p of eligible) {
      try {
        const summary = (await p.complete(SUMMARY_SYSTEM_PROMPT, cleaned)).trim();
        if (!summary) throw new Error("empty response");
        cache.set(key, summary);
        hits.set(key, p.name);
        while (cache.size > cacheLimit) {
          const oldest = cache.keys().next().value as string;
          cache.delete(oldest);
          hits.delete(oldest);
        }
        return { summary, provider: p.name, cached: false };
      } catch (e) {
        log.warn(`[summarize] ${p.name} failed, trying the next provider: ${describe(e)}`);
      }
    }
    throw new SummarizeError("We couldn't summarise this right now. Please try again in a few minutes.");
  };
}

function describe(e: unknown) {
  if (e && typeof e === "object") {
    const status = "status" in e ? (e as { status?: number }).status : undefined;
    const name = e instanceof Error ? e.name : "Error";
    const message = e instanceof Error ? e.message : String(e);
    return `${status ? `${status} ` : ""}${name}: ${message}`.slice(0, 300);
  }
  return String(e);
}
