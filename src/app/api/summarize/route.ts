import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { summarizeText } from "@/lib/ai/free-providers";
import { SummarizeError, parseBullets } from "@/lib/ai/summarizer";

/**
 * POST /api/summarize { text } → { summary, bullets, provider, cached }
 * Summarises any text with the free provider chain (Gemini →
 * Cloudflare). Signed-in users only, so the free quota can't be drained by
 * anonymous callers.
 */
export const maxDuration = 120;

const MAX_INPUT = 2_000_000;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const text = body && typeof body.text === "string" ? body.text : null;
  if (text === null) return NextResponse.json({ error: "Send JSON with a \"text\" string." }, { status: 400 });
  if (text.length > MAX_INPUT) return NextResponse.json({ error: "This text is too long to summarise. Try a shorter section." }, { status: 413 });

  try {
    const r = await summarizeText(text);
    return NextResponse.json({ ...r, bullets: parseBullets(r.summary) });
  } catch (e) {
    if (e instanceof SummarizeError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[summarize] unexpected error", e);
    return NextResponse.json({ error: "We couldn't summarise this right now. Please try again in a few minutes." }, { status: 500 });
  }
}
