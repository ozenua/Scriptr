import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BibleError, getPassage } from "@/lib/bible";

// Signed-in only, and the middleware may refresh session cookies on this response:
// never let a shared cache keep it.
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Not signed in" }, { status: 401, headers: NO_STORE });

  const ref = req.nextUrl.searchParams.get("ref") ?? "";
  const bible = req.nextUrl.searchParams.get("bible");
  try {
    const passage = await getPassage(ref, bible);
    return NextResponse.json(passage, {
      headers: {
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (e) {
    const status = e instanceof BibleError ? e.status : 500;
    const message = e instanceof BibleError ? e.message : "Couldn't load this passage.";
    return NextResponse.json({ error: message }, { status, headers: NO_STORE });
  }
}
