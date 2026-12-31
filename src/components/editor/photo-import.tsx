"use client";

import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Camera, ImagePlus, Loader2, X } from "lucide-react";
import { Alert, Button, cx, inputClass } from "@/components/ui";
import { MAX_PHOTOS, MAX_SIDE } from "@/lib/handwriting/limits";
import { textToNodes } from "@/lib/handwriting/to-doc";

type Photo = { id: string; url: string };
type Step = "pick" | "reading" | "review";

/** Shrink a photo in the browser so uploads stay small; handwriting reads fine at this size. */
async function shrink(file: File): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`“${file.name}” can't be opened here. Try a JPEG or PNG, or take the photo with your camera.`);
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

/**
 * "From photo": photograph handwritten notes, have them read, check the text,
 * then add it to the note. Photos are only sent for reading and never saved.
 */
export function PhotoImport({ editor }: { editor: Editor | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [step, setStep] = useState<Step>("pick");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const reset = () => {
    abort.current?.abort();
    setOpen(false);
    setPhotos([]);
    setStep("pick");
    setText("");
    setError(null);
  };

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const room = MAX_PHOTOS - photos.length;
    const list = [...files].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (list.length > room) setError(`Up to ${MAX_PHOTOS} photos at a time. The first ${room} were added.`);
    const added: Photo[] = [];
    for (const f of list.slice(0, room)) {
      try {
        added.push({ id: crypto.randomUUID(), url: await shrink(f) });
      } catch (e) {
        setError((e as Error).message);
      }
    }
    setPhotos((p) => [...p, ...added]);
    setOpen(true);
  };

  const read = async () => {
    setStep("reading");
    setError(null);
    abort.current = new AbortController();
    try {
      const res = await fetch("/api/notes/read-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: photos.map((p) => p.url) }),
        signal: abort.current.signal,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Couldn't read the photos.");
      if (!body.text?.trim()) throw new Error("No writing was found. Try a closer, well-lit photo of the page.");
      setText(body.text);
      setStep("review");
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setError((e as Error).message);
      setStep("pick");
    }
  };

  // On a laptop the camera is rarely useful: drop photos anywhere on the note, or paste them.
  const [dragging, setDragging] = useState(false);
  const addRef = useRef(add);
  addRef.current = add;
  const stepRef = useRef(step);
  stepRef.current = step;
  useEffect(() => {
    if (!editor) return;
    const images = (dt: DataTransfer | null) =>
      dt ? [...dt.files].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name)) : [];
    const hasFiles = (dt: DataTransfer | null) => !!dt && [...dt.types].includes("Files");
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer) || stepRef.current !== "pick") return;
      depth++;
      setDragging(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e.dataTransfer)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      depth = 0;
      setDragging(false);
      const files = images(e.dataTransfer);
      if (!files.length) return;
      e.preventDefault();
      if (stepRef.current === "pick") void addRef.current(e.dataTransfer!.files);
    };
    const paste = (e: ClipboardEvent) => {
      const files = images(e.clipboardData);
      if (!files.length || stepRef.current !== "pick") return;
      e.preventDefault();
      void addRef.current(e.clipboardData!.files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, [editor]);

  const insert = () => {
    if (!editor) return;
    const nodes = textToNodes(text);
    if (!nodes.length) return reset();
    if (editor.isEmpty) editor.chain().focus().setContent({ type: "doc", content: nodes }, true).run();
    else editor.chain().focus().insertContentAt(editor.state.doc.content.size, nodes).run();
    reset();
  };

  return (
    <>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => input.current?.click()}
        disabled={!editor}
        title="Add text from a photo of handwritten notes. You can also drop or paste photos onto the note."
        aria-label="Add from photo"
        className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl pr-2.5 pl-2.5 text-sm lg:mt-2 text-ink-2 hover:bg-sunken disabled:opacity-30"
      >
        <Camera className="size-4" aria-hidden />
        <span className="max-sm:hidden">From photo</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />

      {dragging && !open ? (
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/45 p-6" aria-hidden>
          <div className="rounded-2xl bg-surface px-8 py-6 text-center shadow-2xl">
            <ImagePlus className="mx-auto size-7 text-accent" />
            <p className="mt-2 font-semibold">Drop photos of your notes</p>
            <p className="text-sm text-muted">They&apos;re read into text you can check. Photos aren&apos;t saved.</p>
          </div>
        </div>
      ) : null}
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          reset();
        }}
        aria-labelledby="photo-import-title"
        className={cx(
          "anim-modal m-auto w-[min(calc(100vw-40px),560px)] rounded-xl bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/45",
          dragging && "ring-4 ring-coral",
        )}
      >
        <div className="max-h-[75dvh] overflow-y-auto p-5">
          <h2 id="photo-import-title" className="font-semibold text-xl">
            {step === "review" ? "Check the text" : "Add from photos"}
          </h2>

          {step === "review" ? (
            <>
              <p className="mt-1 text-sm text-ink-2">
                Fix anything misread before adding it. <span className="font-mono">[?]</span> marks words that couldn&apos;t be read.
              </p>
              <label htmlFor="photo-text" className="sr-only">Text from your photos</label>
              <textarea
                id="photo-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={14}
                className={cx(inputClass, "mt-3 h-auto py-2 font-mono text-sm leading-relaxed")}
              />
              <p className="mt-2 text-xs text-muted">Lines starting with # become headings and - become bullet points.</p>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-2">
                Pages are read in this order. Photos are only used to read the text and aren&apos;t saved.
                <span className="max-lg:hidden"> Drop or paste more photos to add pages.</span>
              </p>
              <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {photos.map((p, i) => (
                  <li key={p.id} className="relative overflow-hidden rounded-lg border border-line bg-surface-2">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a data URL */}
                    <img src={p.url} alt={`Page ${i + 1}`} className="aspect-[3/4] w-full object-cover" />
                    <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-xs text-white">{i + 1}</span>
                    {step === "pick" ? (
                      <button
                        type="button"
                        onClick={() => setPhotos((list) => list.filter((x) => x.id !== p.id))}
                        aria-label={`Remove page ${i + 1}`}
                        className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
                      >
                        <X className="size-3.5" />
                      </button>
                    ) : null}
                  </li>
                ))}
                {step === "pick" && photos.length < MAX_PHOTOS ? (
                  <li>
                    <button
                      type="button"
                      onClick={() => input.current?.click()}
                      className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong text-sm text-muted hover:bg-surface-2/50 hover:text-ink"
                    >
                      <ImagePlus className="size-5" aria-hidden />
                      Add page
                    </button>
                  </li>
                ) : null}
              </ul>
              {step === "reading" ? (
                <p className="mt-4 flex items-center gap-2 text-sm text-ink-2" role="status">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Reading your handwriting… this can take up to a minute.
                </p>
              ) : null}
            </>
          )}
          {error ? <div className="mt-4"><Alert tone="error">{error}</Alert></div> : null}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <Button variant="ghost" onClick={reset}>Cancel</Button>
          {step === "review" ? (
            <Button variant="primary" onClick={insert} disabled={!text.trim()}>
              {editor?.isEmpty ? "Add to note" : "Add to end of note"}
            </Button>
          ) : (
            <Button variant="primary" onClick={read} disabled={!photos.length || step === "reading"}>
              {step === "reading" ? "Reading…" : `Read ${photos.length > 1 ? `${photos.length} pages` : "page"}`}
            </Button>
          )}
        </div>
      </dialog>
    </>
  );
}
