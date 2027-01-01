import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BibleError, DEFAULT_BIBLE_ID, listVersions } from "@/lib/bible";

// Signed-in only, and the middleware may refresh session cookies on this response:
// never let a shared cache keep it.
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Not signed in" }, { status: 401, headers: NO_STORE });
  try {
    return NextResponse.json(
      { versions: await listVersions(), defaultId: DEFAULT_BIBLE_ID },
      { headers: { "Cache-Control": "private, max-age=3600" } },
    );
  } catch (e) {
    const status = e instanceof BibleError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error", versions: [], defaultId: DEFAULT_BIBLE_ID }, { status, headers: NO_STORE });
  }
}
