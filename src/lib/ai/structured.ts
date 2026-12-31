import { z } from "zod";
import type { SummaryProvider } from "./summarizer";

/**
 * Structured output over the free provider chain. Each provider is asked for a
 * single JSON object matching a Zod schema; the reply is parsed and validated
 * here, and a provider whose reply fails is skipped for the next one. Pure apart
 * from the providers it's given, so it can be tested with fakes.
 */

export class AiError extends Error {}

type Log = Pick<Console, "warn">;

/** Pull the JSON object out of a reply that may be wrapped in a code fence or chatter. */
export function extractJson(reply: string): unknown {
  const fenced = reply.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : reply).trim();
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start === -1 || end <= start) throw new SyntaxError("No JSON object in the reply");
    return JSON.parse(body.slice(start, end + 1));
  }
}

export function jsonInstructions(schema: z.ZodType) {
  const shape = JSON.stringify(z.toJSONSchema(schema));
  return (
    "Reply with one JSON object and nothing else: no code fence, no explanation. " +
    "Put ids like S1 or R2 only in the id fields (sources, overview_sources, ref_id); never write them inside sentences. " +
    "It must match this JSON Schema exactly, using every required key (use [] or null when there's nothing to say):\n" +
    shape
  );
}

export function createJsonGenerator(providers: SummaryProvider[], { log = console as Log } = {}) {
  return async function generate<T extends z.ZodType>(
    schema: T,
    system: string,
    prompt: string,
    { maxTokens = 4000 }: { maxTokens?: number } = {},
  ): Promise<{ data: z.infer<T>; model: string }> {
    const eligible = providers.filter((p) => p.enabled && prompt.length <= p.maxChars);
    if (!eligible.length) {
      const longest = Math.max(0, ...providers.filter((p) => p.enabled).map((p) => p.maxChars));
      throw new AiError(longest ? "These notes are too long to read in one go." : "AI isn't set up on this server yet (no Gemini or Cloudflare key).");
    }
    const fullSystem = `${system}\n\n${jsonInstructions(schema)}`;
    for (const p of eligible) {
      try {
        const reply = await p.complete(fullSystem, prompt, { maxTokens, json: true });
        const parsed = schema.safeParse(extractJson(reply));
        if (!parsed.success) throw new Error(`reply didn't match the schema: ${parsed.error.issues[0]?.message ?? "invalid"}`);
        return { data: parsed.data, model: p.name };
      } catch (e) {
        log.warn(`[ai] ${p.name} failed, trying the next provider: ${e instanceof Error ? e.message.slice(0, 300) : String(e)}`);
      }
    }
    throw new AiError("We couldn't generate this right now. Please try again in a few minutes.");
  };
}
