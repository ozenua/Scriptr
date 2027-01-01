import type { TiptapDoc } from "@/lib/types";

// What the web editor's schema holds (StarterKit + underline, highlight, link, checklists).
const NODES = new Set(["doc", "paragraph", "text", "hardBreak", "heading", "bulletList", "orderedList", "listItem", "blockquote", "codeBlock", "horizontalRule", "taskList", "taskItem"]);
const MARKS = new Set(["bold", "italic", "strike", "code", "underline", "highlight", "link"]);

/**
 * A note body the web editor can load. TipTap opens a document with an unknown node or
 * mark as empty (and saving would then wipe the note), so anything it doesn't know is
 * converted first: unknown marks (e.g. the text colour/font the phone editor adds to
 * pasted text) are dropped, and unknown nodes keep their text as plain paragraphs.
 */
export function cleanForWeb(doc: TiptapDoc | null | undefined): TiptapDoc {
  const empty: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };
  if (!doc || doc.type !== "doc") return empty;
  const inline = (n: TiptapDoc) => n.type === "text" || n.type === "hardBreak";
  const node = (n: TiptapDoc): TiptapDoc[] => {
    const marks = n.marks?.filter((m) => MARKS.has(m.type));
    if (NODES.has(n.type)) {
      const out: TiptapDoc = { ...n };
      if (n.marks) out.marks = marks?.length ? marks : undefined;
      if (n.content) out.content = n.content.flatMap(node);
      return [out];
    }
    const kids = (n.content ?? []).flatMap(node);
    if (!kids.length) return [];
    return kids.every(inline) ? [{ type: "paragraph", content: kids }] : kids;
  };
  const content = (doc.content ?? []).flatMap(node).flatMap((b) => (inline(b) ? [{ type: "paragraph", content: [b] }] : [b]));
  return { ...doc, content: content.length ? content : empty.content };
}
