import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { SYSTEM_PROMPT } from "./prompt";

/**
 * Claude client for AI insights. Credentials come from the environment
 * (ANTHROPIC_API_KEY, or an `ant auth login` profile on a developer machine).
 */
export const AI_MODEL = process.env.AI_MODEL || "claude-opus-5-6";

export class AiError extends Error {}

let client: Anthropic | null = null;

type Effort = "low" | "medium" | "high";

export async function generate<T extends z.ZodType>(
  schema: T,
  prompt: string,
  { effort = "medium", maxTokens = 16000 }: { effort?: Effort; maxTokens?: number } = {},
): Promise<{ data: z.infer<T>; model: string }> {
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      client ??= new Anthropic();
      res = await client.beta.messages.parse({
        model: AI_MODEL,
        max_tokens: maxTokens,
        // If a safety classifier declines, the API retries on a suitable model in the same call.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort, format: betaZodOutputFormat(schema) },
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: prompt }],
      });
    } catch (e) {
      throw new AiError(describe(e));
    }

    if (res.stop_reason === "schema_enforcement_failed" && attempt < 2) continue; // discard and resend once
    if (res.stop_reason === "refusal") throw new AiError("Claude declined to summarise this content.");
    if (res.stop_reason === "max_tokens") throw new AiError("The notes were too long to summarise in one go.");
    if (res.stop_reason !== "end_turn" || !res.parsed_output)
      throw new AiError("The summary came back incomplete. Try again.");
    return { data: res.parsed_output as z.infer<T>, model: res.model };
  }
}

function describe(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return "AI isn't set up on this server yet (no working Claude credentials).";
  if (e instanceof Anthropic.RateLimitError) return "Claude is busy right now. Try again in a minute.";
  if (e instanceof Anthropic.BadRequestError) {
    if (/credit balance/i.test(e.message)) return "The Claude account has no credits left.";
    return "Claude couldn't process this request.";
  }
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach Claude. Check the connection and try again.";
  if (e instanceof Anthropic.APIError) return "Claude returned an error. Try again.";
  if (e instanceof SyntaxError) return "The summary came back incomplete. Try again.";
  // The client throws before any request when no credentials are configured at all.
  if (e instanceof Error && /api key|apiKey|credential|auth/i.test(e.message))
    return "AI isn't set up on this server yet (no working Claude credentials).";
  return "Something went wrong while generating. Try again.";
}
