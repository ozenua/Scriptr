import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Data export (PRD 16.7 / 18.3): everything the user owns, as JSON. */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const tables = ["profiles", "user_preferences", "notes", "series", "topics", "note_topics", "scripture_references", "note_scriptures", "activity_logs", "ai_insights", "audio_recordings", "audio_segments", "transcripts", "progress_days", "progress_refs"];
  const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
  for (const t of tables) {
    const { data } = await supabase.from(t).select("*");
    out[t] = data ?? [];
  }
  // Community: only your own side of it (not other members' data).
  const uid = auth.user.id;
  const [friends, memberships, shared] = await Promise.all([
    supabase.from("friendships").select("*"),
    supabase.from("group_members").select("group_id, role, joined_at, groups(name)").eq("user_id", uid),
    supabase.from("group_notes").select("group_id, note_id, shared_at").eq("shared_by", uid),
  ]);
  out.friendships = friends.data ?? [];
  out.group_memberships = memberships.data ?? [];
  out.shared_notes = shared.data ?? [];
  return new NextResponse(JSON.stringify(out, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="scriptr-export-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
