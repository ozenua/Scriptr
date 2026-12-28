import { describe, expect, it } from "vitest";
import { textToNodes } from "./to-doc";

describe("handwriting text to note", () => {
  it("keeps headings, lists, quotes and paragraphs", () => {
    const nodes = textToNodes("# Grace that saves\nFor all have sinned, Rom 3vs23\n\n- Grace is a gift\n- Faith receives it\n1. Repent\n2. Believe\n> For God so loved the world");
    expect(nodes.map((n) => n.type)).toEqual(["heading", "paragraph", "bulletList", "orderedList", "blockquote"]);
    expect(nodes[0]).toMatchObject({ attrs: { level: 2 }, content: [{ text: "Grace that saves" }] });
    expect(nodes[2].content).toHaveLength(2);
    expect(nodes[3].content).toHaveLength(2);
  });
  it("marks emphasised words and keeps unreadable markers", () => {
    const [p] = textToNodes("Jesus is **Lord** of [?] and *all*");
    expect(p.content).toEqual([
      { type: "text", text: "Jesus is " },
      { type: "text", text: "Lord", marks: [{ type: "bold" }] },
      { type: "text", text: " of [?] and " },
      { type: "text", text: "all", marks: [{ type: "italic" }] },
    ]);
  });
  it("keeps spaced-out list items in one list", () => {
    const nodes = textToNodes("- Grace is a gift\n\n- We receive it by faith\n\n1. Admit\n\n2. Believe\n\nAmen.");
    expect(nodes.map((n) => [n.type, n.content?.length])).toEqual([["bulletList", 2], ["orderedList", 2], ["paragraph", 1]]);
  });
  it("joins lines broken at the page edge", () => {
    const nodes = textToNodes("Sin took away our covering, away\nfrom the garden. Man sinned,\nhe disobeyed God.\n- I have been forgiven, I have been\nrestituted.\nTrespass offering is always an overpayment.\nnew line after a full stop stays");
    expect(nodes.map((n) => n.type)).toEqual(["paragraph", "bulletList", "paragraph", "paragraph"]);
    expect(nodes[0].content?.[0].text).toBe("Sin took away our covering, away from the garden. Man sinned, he disobeyed God.");
    expect(nodes[1].content?.[0].content?.[0].content?.[0].text).toBe("I have been forgiven, I have been restituted.");
  });
  it("ignores blank input", () => {
    expect(textToNodes("\n\n  \n")).toEqual([]);
  });
});
