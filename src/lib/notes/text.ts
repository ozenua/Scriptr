import type { TiptapDoc } from "@/lib/types";

const BLOCKS = new Set([
  "paragraph", "heading", "blockquote", "listItem", "taskItem", "bulletList", "orderedList", "taskList", "codeBlock",
]);

/** Plain text of a Tiptap document; blocks separated by newlines. */
export function docToText(doc: TiptapDoc | null | undefined): string {
  if (!doc) return "";
  const out: string[] = [];
  const walk = (n: TiptapDoc) => {
    if (n.type === "text") {
      out.push(n.text ?? "");
      return;
    }
    if (n.type === "hardBreak") {
      out.push("\n");
      return;
    }
    n.content?.forEach(walk);
    if (BLOCKS.has(n.type)) out.push("\n");
  };
  walk(doc);
  return out.join("").replace(/\n{3,}/g, "\n\n").trim();
}

/** Rough sanity check so arbitrary JSON can't be stored as a note body. */
export function isDoc(v: unknown): v is TiptapDoc {
  return !!v && typeof v === "object" && (v as TiptapDoc).type === "doc";
}
