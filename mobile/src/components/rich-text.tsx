import type { TiptapDoc } from "@shared/types";
import { findScriptureRefs } from "@shared/scripture/parse";
import { Fragment, type ReactNode } from "react";
import { Text, View } from "react-native";
import { color, font } from "~/theme";

const base = { fontFamily: font.regular, fontSize: 16, lineHeight: 26.4, color: color.text, letterSpacing: -0.32 };

/** Scripture references in coral, underlined, as in the Figma editor. */
function withRefs(text: string, key: string | number): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of findScriptureRefs(text)) {
    if (m.start > at) out.push(text.slice(at, m.start));
    out.push(
      <Text key={`${key}-${m.start}`} style={{ color: color.accent, fontFamily: font.medium, textDecorationLine: "underline" }}>
        {text.slice(m.start, m.end)}
      </Text>,
    );
    at = m.end;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

function inline(nodes: TiptapDoc[] | undefined): ReactNode[] {
  return (nodes ?? []).map((n, i) => {
    if (n.type === "hardBreak") return "\n";
    if (n.type !== "text") return null;
    const marks = new Set((n.marks ?? []).map((m) => m.type));
    // Only set what a mark changes, so text inherits the block's font (e.g. a heading's weight).
    return (
      <Text
        key={i}
        style={{
          ...(marks.has("bold") ? { fontFamily: font.semibold } : {}),
          ...(marks.has("italic") ? { fontStyle: "italic" as const } : {}),
          ...(marks.has("underline") ? { textDecorationLine: "underline" as const } : marks.has("strike") ? { textDecorationLine: "line-through" as const } : {}),
          ...(marks.has("highlight") ? { backgroundColor: "#fff3b0" } : {}),
          ...(marks.has("link") ? { color: color.accent } : {}),
        }}
      >
        {marks.has("link") ? n.text : withRefs(n.text ?? "", i)}
      </Text>
    );
  });
}

function Block({ node, index, ordered }: { node: TiptapDoc; index: number; ordered?: boolean }): ReactNode {
  switch (node.type) {
    case "heading": {
      const level = Number(node.attrs?.level ?? 2);
      return <Text style={[base, { fontFamily: font.semibold, fontSize: level === 1 ? 24 : level === 2 ? 21 : 18, lineHeight: level === 1 ? 31 : 28, color: color.ink, marginTop: 6 }]}>{inline(node.content)}</Text>;
    }
    case "bulletList":
    case "orderedList":
    case "taskList":
      return (
        <View style={{ gap: 4 }}>
          {(node.content ?? []).map((item, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={[base, { width: 20, color: color.secondary }]}>
                {node.type === "orderedList" ? `${i + 1}.` : node.type === "taskList" ? (item.attrs?.checked ? "☑" : "☐") : "•"}
              </Text>
              <View style={{ flex: 1, gap: 4 }}>
                {(item.content ?? []).map((c, j) => <Block key={j} node={c} index={j} ordered={ordered} />)}
              </View>
            </View>
          ))}
        </View>
      );
    case "blockquote":
      return (
        <View style={{ borderLeftWidth: 3, borderLeftColor: color.hairline, paddingLeft: 12, gap: 8 }}>
          {(node.content ?? []).map((c, j) => <Block key={j} node={c} index={j} />)}
        </View>
      );
    case "horizontalRule":
      return <View style={{ height: 1, backgroundColor: color.hairline, marginVertical: 8 }} />;
    default:
      return node.content || node.type === "paragraph" ? <Text key={index} style={base}>{inline(node.content)}</Text> : null;
  }
}

/** Read-only view of a note body that has formatting the phone can't edit yet. */
export function RichText({ doc }: { doc: TiptapDoc }) {
  return (
    <View style={{ gap: 12 }}>
      {(doc.content ?? []).map((b, i) => (
        <Fragment key={i}><Block node={b} index={i} /></Fragment>
      ))}
    </View>
  );
}
