import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { docToText, isDoc } from "@/lib/notes/text";
import { syncNoteScriptures } from "@/lib/notes/scan";
import { parseRefKey } from "@/lib/scripture/parse";

const FIELDS = ["title", "minister_name", "location", "study_topic", "note_date", "primary_scripture"] as const;

/**
 * Autosave endpoint. Uses optimistic concurrency on `revision`: a save based on
 * an older revision is rejected with 409 and the server copy, so the client can
 * show a conflict instead of silently overwriting (PRD 17.4).
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const { data: current, error: readErr } = await supabase
    .from("notes")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "Note not found" }, { status: 404 });

  const base = Number(body.baseRevision);
  if (!body.force && base !== current.revision) {
    return NextResponse.json({ error: "conflict", note: current }, { status: 409 });
  }

  const patch: Record<string, unknown> = {};
  for (const f of FIELDS) {
    if (f in body) {
      const v = body[f];
      if (v !== null && typeof v !== "string") return NextResponse.json({ error: `Invalid ${f}` }, { status: 400 });
      patch[f] = f === "title" ? ((v as string | null) ?? "").slice(0, 300) : v === "" ? null : v;
    }
  }
  if (patch.note_date === null) delete patch.note_date;
  if (typeof patch.note_date === "string" && !/^\d{4}-\d{2}-\d{2}$/.test(patch.note_date))
    return NextResponse.json({ error: "Invalid date" }, { status: 400 });
  if (typeof patch.primary_scripture === "string" && !parseRefKey(patch.primary_scripture))
    return NextResponse.json({ error: "Invalid primary scripture" }, { status: 400 });

  let text: string | null = null;
  if ("content" in body) {
    if (!isDoc(body.content)) return NextResponse.json({ error: "Invalid content" }, { status: 400 });
    text = docToText(body.content);
    patch.content = body.content;
    patch.content_text = text;
  }

  const { data: saved, error } = await supabase
    .from("notes")
    .update({ ...patch, revision: current.revision + 1 })
    .eq("id", id)
    .eq("revision", current.revision)
    .select("id, revision, updated_at, title, note_date")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!saved) {
    const { data: latest } = await supabase.from("notes").select("*").eq("id", id).maybeSingle();
    return NextResponse.json({ error: "conflict", note: latest }, { status: 409 });
  }

  let scriptures = undefined;
  if (text !== null) {
    try {
      scriptures = await syncNoteScriptures(supabase, auth.user.id, id, text);
    } catch {
      // The note is saved; a failed scan is retried on the next save.
    }
  }
  return NextResponse.json({ ...saved, scriptures });
}
