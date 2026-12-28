import "server-only";
import OpenAI from "openai";

/**
 * Read handwritten (or printed) notes from photos with Gemini's free tier,
 * through its OpenAI-compatible endpoint. Photos are sent once and not kept.
 */
const MODEL = process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const PROMPT = `You are transcribing photos of someone's handwritten sermon or Bible study notes.

Write out exactly what is written, in reading order. The photos are pages of the same notes, in order.
- Keep their words, spelling of names, abbreviations and Scripture references as written (e.g. "Rom 3vs23", "Jn 3:16"). Do not expand, correct, summarise or add anything.
- Keep capital letters as written (e.g. "DAY 1", "KABOD").
- Keep the structure using only this format:
  "# " for a title or heading, "- " for bullet points (including lines that start with an arrow or a dot), "1. " for numbered points, "> " for a quoted verse, a blank line between paragraphs.
- Join lines that are one sentence broken by the page edge.
- Put [?] where a word can't be read. Skip crossed-out text, doodles and page numbers.
- If a photo has no writing, write nothing for it.
Reply with the transcription only, no preamble or commentary.`;

export class ReadError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

export function readerReady() {
  return !!process.env.GEMINI_API_KEY;
}

let client: OpenAI | null = null;

export async function readHandwriting(images: string[]): Promise<string> {
  client ??= new OpenAI({
    apiKey: process.env.GEMINI_API_KEY,
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    timeout: 120_000,
    maxRetries: 1,
  });
  try {
    const res = await client.chat.completions.create({
      model: MODEL,
      temperature: 0,
      max_tokens: 8000,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: PROMPT },
            ...images.map((url) => ({ type: "image_url" as const, image_url: { url } })),
          ],
        },
      ],
    });
    return (res.choices[0]?.message?.content ?? "").replace(/^```[a-z]*\n?|\n?```$/g, "").trim();
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 429) throw new ReadError("The free reading allowance is used up for now. Try again in a minute.", 429);
    if (status === 400) throw new ReadError("Those photos couldn't be read. Try a clearer, well-lit photo.", 400);
    throw new ReadError("Couldn't reach the reading service. Try again in a moment.");
  }
}
