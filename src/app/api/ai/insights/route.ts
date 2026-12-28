import { after, NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getInsight, InsightError, isStale, startInsight } from "@/lib/ai/jobs";
import type { InsightScope } from "@/lib/ai/schema";

/**
 * AI insights. POST starts (or restarts) generation and returns at once; the
 * model call runs after the response (PRD 13.5: asynchronous). GET returns
 * the current state for polling.
 */
export const maxDuration = 300;

const SCOPES: InsightScope[] = ["note_summary", "note_topics", "series", "topic"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parse(scope: unknown, targetId: unknown) {
  if (typeof scope !== "string" || !SCOPES.includes(scope as InsightScope)) return null;
  if (typeof targetId !== "string" || !UUID.test(targetId)) return null;
  return { scope: scope as InsightScope, targetId };
}

async function auth() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

export async function GET(req: NextRequest) {
  const { supabase, user } = await auth();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const p = parse(req.nextUrl.searchParams.get("scope"), req.nextUrl.searchParams.get("targetId"));
  if (!p) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const insight = await getInsight(supabase, p.scope, p.targetId);
  const stale = insight?.status === "ready" && insight.content ? await isStale(supabase, insight) : false;
  return NextResponse.json({ insight, stale });
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await auth();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const p = parse(body?.scope, body?.targetId);
  if (!p) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const auto = body?.auto === true;

  if (auto) {
    // Automatic runs only for note insights, and only when the user's settings allow it (PRD 16.6).
    if (p.scope !== "note_summary" && p.scope !== "note_topics") return NextResponse.json({ insight: null, started: false });
    const { data: prefs } = await supabase.from("user_preferences").select("ai_preferences").eq("user_id", user.id).maybeSingle();
    const ai = (prefs?.ai_preferences ?? {}) as { autoTopics?: boolean; autoSummaries?: boolean };
    const allowed = p.scope === "note_topics" ? ai.autoTopics !== false : ai.autoSummaries === true;
    if (!allowed) return NextResponse.json({ insight: await getInsight(supabase, p.scope, p.targetId), started: false });
  }

  try {
    const { insight, run } = await startInsight(supabase, user.id, p.scope, p.targetId, { auto });
    if (run) after(run);
    return NextResponse.json({ insight, started: !!run });
  } catch (e) {
    if (e instanceof InsightError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[ai] start failed", e);
    return NextResponse.json({ error: "Couldn't start. Try again." }, { status: 500 });
  }
}
