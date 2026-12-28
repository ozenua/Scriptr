import type { TiptapDoc } from "@/lib/types";

/**
 * Turn the transcribed text into Tiptap nodes. The model is asked for a small,
 * predictable Markdown subset: "# " headings, "- " or "1. " list items,
 * "> " quotes and plain paragraphs. Anything else is kept as plain text.
 */
export function textToNodes(text: string): TiptapDoc[] {
  const nodes: TiptapDoc[] = [];
  const para = (t: string): TiptapDoc => ({ type: "paragraph", content: t ? inline(t) : undefined });
  let list: { type: "bulletList" | "orderedList"; items: TiptapDoc[] } | null = null;
  const flush = () => {
    if (list) nodes.push({ type: list.type, content: list.items });
    list = null;
  };

  for (const raw of joinWrapped(text)) {
    const line = raw.trimEnd();
    const t = line.trim();
    // Blank lines separate paragraphs; they don't end a list (models often space list items out).
    if (!t) continue;
    const h = /^(#{1,3})\s+(.*)$/.exec(t);
    const b = /^[-*•]\s+(.*)$/.exec(t);
    const o = /^\d+[.)]\s+(.*)$/.exec(t);
    const q = /^>\s?(.*)$/.exec(t);
    if (b || o) {
      const type = b ? "bulletList" : "orderedList";
      if (list && list.type !== type) flush();
      list ??= { type, items: [] };
      list.items.push({ type: "listItem", content: [para((b ?? o)![1])] });
      continue;
    }
    flush();
    if (h) nodes.push({ type: "heading", attrs: { level: Math.min(3, h[1].length + 1) }, content: inline(h[2]) });
    else if (q) nodes.push({ type: "blockquote", content: [para(q[1])] });
    else nodes.push(para(t));
  }
  flush();
  return nodes;
}

/** **bold** and *italic* (for underlined / emphasised words); everything else as text. */
function inline(t: string): TiptapDoc[] {
  const out: TiptapDoc[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  for (let m = re.exec(t); m; m = re.exec(t)) {
    if (m.index > last) out.push({ type: "text", text: t.slice(last, m.index) });
    out.push({ type: "text", text: m[1] ?? m[2], marks: [{ type: m[1] ? "bold" : "italic" }] });
    last = m.index + m[0].length;
  }
  if (last < t.length) out.push({ type: "text", text: t.slice(last) });
  return out;
}

/**
 * Lines broken at the edge of the page: a line that starts with a small letter
 * continues the line before it (a paragraph or list item), unless that line ended
 * a sentence or the list/heading syntax says otherwise.
 */
export function joinWrapped(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const t = raw.trim();
    const prev = out[out.length - 1];
    const continues = /^[a-z(]/.test(t) && prev && prev.trim() && !/^#/.test(prev.trim()) && !/[.!?:]["”’)]?$/.test(prev.trim());
    if (continues) out[out.length - 1] = `${prev.trimEnd()} ${t}`;
    else out.push(raw);
  }
  return out;
}
