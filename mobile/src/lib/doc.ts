import type { TiptapDoc } from "@shared/types";

/**
 * Note bodies are stored as rich-text documents in the web editor's (TipTap) format.
 * The app edits them with TenTap, which runs the same engine, so these node and mark
 * types pass through unchanged. Anything else (code blocks, horizontal lines) would be
 * dropped by the app's editor, so a note containing one opens read-only instead.
 */
const NODES = new Set(["doc", "paragraph", "text", "hardBreak", "heading", "bulletList", "orderedList", "listItem", "taskList", "taskItem", "blockquote"]);
const MARKS = new Set(["bold", "italic", "strike", "underline", "code", "link", "highlight"]);

export function unsupportedTypes(doc: TiptapDoc | null | undefined): string[] {
  const found = new Set<string>();
  const walk = (n: TiptapDoc) => {
    if (!NODES.has(n.type)) found.add(n.type);
    n.marks?.forEach((m) => { if (!MARKS.has(m.type)) found.add(m.type); });
    n.content?.forEach(walk);
  };
  if (doc) walk(doc);
  return [...found];
}

export const EMPTY_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

/** Same document, ignoring key order, so loading a note doesn't count as an edit. */
export function sameDoc(a: unknown, b: unknown) {
  const norm = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(norm) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as object).filter(([, x]) => x !== undefined && x !== null).sort(([x], [y]) => x.localeCompare(y)).map(([k, x]) => [k, norm(x)])) : v;
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}
