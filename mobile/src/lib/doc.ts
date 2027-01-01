import type { TiptapDoc } from "@shared/types";

/**
 * Note bodies are stored as rich-text documents in the web editor's (TipTap) format.
 * The app edits them with TenTap, which runs the same engine, so these node and mark
 * types pass through unchanged. Anything else is converted by `forApp` so every note
 * stays editable in the app.
 */
const NODES = new Set(["doc", "paragraph", "text", "hardBreak", "heading", "bulletList", "orderedList", "listItem", "taskList", "taskItem", "blockquote"]);
const MARKS = new Set(["bold", "italic", "strike", "underline", "code", "link", "highlight"]);

export const EMPTY_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

/** Same document, ignoring key order, so loading a note doesn't count as an edit. */
export function sameDoc(a: unknown, b: unknown) {
  const norm = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(norm) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as object).filter(([, x]) => x !== undefined && x !== null).sort(([x], [y]) => x.localeCompare(y)).map(([k, x]) => [k, norm(x)])) : v;
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

/** Plain text of a document, one line per block, for summaries. */
export function docText(doc: TiptapDoc | null | undefined): string {
  const lines: string[] = [];
  const walk = (n: TiptapDoc) => {
    if (n.type === "text") return void (lines[lines.length - 1] += n.text ?? "");
    if (n.type === "hardBreak") return void (lines[lines.length - 1] += "\n");
    if (n.type === "paragraph" || n.type === "heading") lines.push("");
    n.content?.forEach(walk);
  };
  if (doc) walk(doc);
  return lines.filter((l) => l.trim()).join("\n");
}

/** Paragraphs for inserting plain text (a transcript, a read photo) into the editor. */
export function paragraphs(text: string): TiptapDoc[] {
  return text
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => ({ type: "paragraph", content: [{ type: "text", text: p }] }));
}

/**
 * A note body the app's editor (and the web's) can hold, so no note is ever read-only:
 * - text styles TenTap adds to pasted or dictated text (colour, font) are dropped; the
 *   words stay, and the web editor doesn't know those styles anyway;
 * - a code block made on the web becomes lines in the code style;
 * - a divider becomes a line of dashes you can keep or delete;
 * - anything else unknown keeps its text, as plain paragraphs.
 */
export function forApp(doc: TiptapDoc | null | undefined): TiptapDoc {
  if (!doc || doc.type !== "doc") return EMPTY_DOC;
  const inline = (n: TiptapDoc) => n.type === "text" || n.type === "hardBreak";
  const node = (n: TiptapDoc): TiptapDoc[] => {
    if (n.type === "text") {
      const marks = n.marks?.filter((m) => MARKS.has(m.type));
      return [{ ...n, marks: marks?.length ? marks : undefined }];
    }
    if (n.type === "codeBlock") {
      const text = (n.content ?? []).map((c) => c.text ?? "").join("");
      return text.split("\n").map((line) => (line ? { type: "paragraph", content: [{ type: "text", text: line, marks: [{ type: "code" }] }] } : { type: "paragraph" }));
    }
    if (n.type === "horizontalRule") return [{ type: "paragraph", content: [{ type: "text", text: "———" }] }];
    if (NODES.has(n.type)) {
      const out: TiptapDoc = { ...n };
      if (n.content) out.content = n.content.flatMap(node);
      if (n.marks) out.marks = n.marks.filter((m) => MARKS.has(m.type));
      return [out];
    }
    // Unknown: keep its text. Inline children go into a paragraph; block children stand on their own.
    const kids = (n.content ?? []).flatMap(node);
    if (!kids.length) return [];
    return kids.every(inline) ? [{ type: "paragraph", content: kids }] : kids;
  };
  const content = (doc.content ?? []).flatMap(node).flatMap((b) => (inline(b) ? [{ type: "paragraph", content: [b] }] : [b]));
  return { ...doc, content: content.length ? content : EMPTY_DOC.content };
}
