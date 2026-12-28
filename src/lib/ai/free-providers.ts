import "server-only";
import OpenAI from "openai";
import { createSummarizer, type SummaryProvider } from "./summarizer";

/**
 * The free-tier providers, tried in this order. Each is an OpenAI-compatible
 * endpoint reached through the `openai` SDK with a custom baseURL. SDK
 * retries are off: on a 429, timeout or error we move straight to the next
 * provider instead of spending more of the same provider's quota.
 */
function provider(opts: {
  name: string;
  model: string;
  baseURL: string;
  apiKey: string | undefined;
  maxChars: number;
  timeoutMs: number;
  extraReady?: boolean;
}): SummaryProvider {
  const enabled = !!opts.apiKey && opts.extraReady !== false;
  let client: OpenAI | null = null;
  return {
    name: opts.model,
    maxChars: opts.maxChars,
    enabled,
    async complete(system, text) {
      client ??= new OpenAI({ apiKey: opts.apiKey, baseURL: opts.baseURL, timeout: opts.timeoutMs, maxRetries: 0 });
      const res = await client.chat.completions.create({
        model: opts.model,
        max_tokens: 500,
        temperature: 0.3,
        messages: [
          { role: "system", content: system },
          { role: "user", content: text },
        ],
      });
      return res.choices[0]?.message?.content ?? "";
    },
  };
}

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

export const FREE_PROVIDERS: SummaryProvider[] = [
  provider({
    name: "gemini",
    // gemini-2.5-flash-lite is closed to new API keys; override with GEMINI_MODEL if needed.
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    apiKey: process.env.GEMINI_API_KEY,
    maxChars: 2_000_000,
    timeoutMs: 90_000, // very long inputs take a while
  }),
  provider({
    name: "cloudflare",
    model: "@cf/meta/llama-3.1-8b-instruct-fast",
    baseURL: `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`,
    apiKey: process.env.CLOUDFLARE_API_TOKEN,
    extraReady: !!accountId,
    maxChars: 12_000, // conserve the daily free Neuron allowance
    timeoutMs: 20_000,
  }),
];

/** Process-wide summariser; its SHA-256 cache means repeat requests cost no quota. */
export const summarizeText = createSummarizer(FREE_PROVIDERS);
