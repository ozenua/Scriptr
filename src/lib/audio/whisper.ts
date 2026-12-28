import "server-only";

/**
 * Speech to text with Cloudflare Workers AI Whisper (free within the Workers
 * AI daily allowance; Cloudflare doesn't train on the audio). Uses the same
 * CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN as the free summaries.
 */
export const WHISPER_MODEL = "@cf/openai/whisper-large-v3-turbo";

export class TranscribeError extends Error {
  constructor(message: string, public retryable = false) {
    super(message);
  }
}

export const whisperReady = () => !!process.env.CLOUDFLARE_ACCOUNT_ID && !!process.env.CLOUDFLARE_API_TOKEN;

async function once(audio: ArrayBuffer): Promise<string> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${WHISPER_MODEL}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ audio: Buffer.from(audio).toString("base64"), language: "en", vad_filter: true }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new TranscribeError("Couldn't reach the transcription service.", true);
  }
  const body = (await res.json().catch(() => null)) as
    | { success?: boolean; result?: { text?: string }; errors?: { code?: number; message?: string }[] }
    | null;
  if (res.ok && body?.success && typeof body.result?.text === "string") return body.result.text.trim();

  const msg = body?.errors?.map((e) => e.message).join("; ") ?? "";
  if (res.status === 401 || res.status === 403) throw new TranscribeError("Transcription isn't set up on this server (the Cloudflare token was rejected).");
  if (res.status === 429 || /neuron|allocation|limit/i.test(msg))
    throw new TranscribeError("Today's free transcription allowance has been used. Try again tomorrow; your recording is safe.", res.status === 429 && !/neuron|allocation/i.test(msg));
  if (/decode|format|invalid audio/i.test(msg)) throw new TranscribeError("This audio format couldn't be read. Supported formats: WebM, MP4/M4A, Ogg, MP3 and WAV.");
  throw new TranscribeError("The transcription service had a problem.", res.status >= 500);
}

/** Transcribes one audio file, retrying transient failures twice. */
export async function transcribeAudio(audio: ArrayBuffer): Promise<string> {
  if (!whisperReady()) throw new TranscribeError("Transcription isn't set up on this server yet.");
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await once(audio);
    } catch (e) {
      last = e;
      if (!(e instanceof TranscribeError) || !e.retryable) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw last;
}
