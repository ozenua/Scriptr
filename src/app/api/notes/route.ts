import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { docToText, isDoc } from "@/lib/notes/text";
import { syncNoteScriptures } from "@/lib/notes/scan";

/** Create a note with content (used by "Keep both" in conflict resolution). */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => null);
  if (!b || !["sermon", "study"].includes(b.note_type)) return NextResponse.json({ error: "Invalid note" }, { status: 400 });
  const content = isDoc(b.content) ? b.content : { type: "doc", content: [{ type: "paragraph" }] };
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.slice(0, 300) : null);
  const text = docToText(content);
  const { data, error } = await supabase
    .from("notes")
    .insert({
      user_id: auth.user.id,
      note_type: b.note_type,
      title: str(b.title) ?? "",
      content,
      content_text: text,
      minister_name: str(b.minister_name),
      location: str(b.location),
      study_topic: str(b.study_topic),
      ...(typeof b.note_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.note_date) ? { note_date: b.note_date } : {}),
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await syncNoteScriptures(supabase, auth.user.id, data.id, text).catch(() => {});
  return NextResponse.json({ id: data.id }, { status: 201 });
}
