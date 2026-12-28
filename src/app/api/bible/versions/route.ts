import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BibleError, DEFAULT_BIBLE_ID, listVersions } from "@/lib/bible";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  try {
    return NextResponse.json({ versions: await listVersions(), defaultId: DEFAULT_BIBLE_ID });
  } catch (e) {
    const status = e instanceof BibleError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error", versions: [], defaultId: DEFAULT_BIBLE_ID }, { status });
  }
}
