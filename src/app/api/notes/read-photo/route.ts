import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ReadError, readHandwriting, readerReady } from "@/lib/handwriting/read";
import { MAX_PHOTOS } from "@/lib/handwriting/limits";

/** Photos of handwritten notes → text. Nothing is stored; the text goes back to the editor for review. */
export const maxDuration = 120;

const MAX_BYTES = 5 * 1024 * 1024; // per photo, after the browser shrinks it
const DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!readerReady()) return NextResponse.json({ error: "Reading photos isn't set up on this server yet." }, { status: 503 });

  const body = await req.json().catch(() => null);
  const images: unknown = body?.images;
  if (!Array.isArray(images) || !images.length) return NextResponse.json({ error: "Add at least one photo." }, { status: 400 });
  if (images.length > MAX_PHOTOS) return NextResponse.json({ error: `Up to ${MAX_PHOTOS} photos at a time.` }, { status: 400 });
  for (const img of images) {
    if (typeof img !== "string" || !DATA_URL.test(img)) return NextResponse.json({ error: "That file isn't a supported photo." }, { status: 400 });
    if (img.length * 0.75 > MAX_BYTES) return NextResponse.json({ error: "One of the photos is too large." }, { status: 413 });
  }

  try {
    const text = await readHandwriting(images as string[]);
    return NextResponse.json({ text });
  } catch (e) {
    const err = e instanceof ReadError ? e : new ReadError("Something went wrong reading the photos.");
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
}
