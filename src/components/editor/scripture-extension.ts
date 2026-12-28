import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import { findScriptureRefs, formatRef, refKey } from "@/lib/scripture/parse";
import type { DisplayMode } from "@/lib/types";

export interface ScriptureStorage {
  mode: DisplayMode;
  removed: Set<string>;
  /** refKey -> passage text, for compact/full display modes */
  passages: Map<string, string>;
  onOpen: (key: string, anchor: DOMRect) => void;
  onKeys: (keys: string[]) => void;
}

export const scripturePluginKey = new PluginKey<DecorationSet>("scripture");

/** Text of a textblock where each inline leaf occupies one char, so offsets map 1:1 to positions. */
function blockText(node: PMNode) {
  let s = "";
  node.forEach((child) => {
    s += child.isText ? child.text! : "\n".repeat(child.nodeSize);
  });
  return s;
}

function build(doc: PMNode, st: ScriptureStorage) {
  const decos: Decoration[] = [];
  const keys: string[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.type.name === "codeBlock") return false;
    const text = blockText(node);
    for (const m of findScriptureRefs(text)) {
      const key = refKey(m.ref);
      keys.push(key);
      const from = pos + 1 + m.start;
      const to = pos + 1 + m.end;
      const removed = st.removed.has(key);
      decos.push(
        Decoration.inline(from, to, {
          class: removed ? "scripture-ref is-removed" : "scripture-ref",
          "data-ref": key,
          title: removed ? `${formatRef(m.ref)} (not linked)` : formatRef(m.ref),
        }),
      );
      if (!removed && st.mode !== "hidden") {
        const passage = st.passages.get(key);
        if (passage) {
          decos.push(
            Decoration.widget(
              to,
              () => {
                const el = document.createElement("span");
                el.className = st.mode === "full" ? "scripture-full" : "scripture-preview";
                el.contentEditable = "false";
                el.setAttribute("aria-hidden", "true");
                el.textContent =
                  st.mode === "full" ? passage : `“${passage.replace(/\[\d+\]\s*/g, "").slice(0, 90).trim()}…”`;
                return el;
              },
              { side: 1, key: `${st.mode}:${key}:${to}`, ignoreSelection: true },
            ),
          );
        }
      }
    }
    return false;
  });
  return { set: DecorationSet.create(doc, decos), keys };
}

export const ScriptureHighlight = Extension.create<object, ScriptureStorage>({
  name: "scripture",

  addStorage() {
    return {
      mode: "hidden",
      removed: new Set(),
      passages: new Map(),
      onOpen: () => {},
      onKeys: () => {},
    };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    let lastKeys = "";
    const report = (keys: string[], force = false) => {
      const sig = keys.join("|");
      if (force || sig !== lastKeys) {
        lastKeys = sig;
        queueMicrotask(() => storage.onKeys([...new Set(keys)]));
      }
    };
    return [
      new Plugin<DecorationSet>({
        key: scripturePluginKey,
        state: {
          init: (_, { doc }) => {
            const r = build(doc, storage);
            report(r.keys);
            return r.set;
          },
          apply: (tr, old) => {
            const forced = !!tr.getMeta(scripturePluginKey);
            if (!tr.docChanged && !forced) return old;
            const r = build(tr.doc, storage);
            report(r.keys, forced);
            return r.set;
          },
        },
        props: {
          decorations: (state) => scripturePluginKey.getState(state),
          handleClick: (_view, _pos, event) => {
            const el = (event.target as HTMLElement | null)?.closest?.("[data-ref]") as HTMLElement | null;
            if (!el) return false;
            // Let modifier-clicks place the cursor for editing.
            if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return false;
            storage.onOpen(el.dataset.ref!, el.getBoundingClientRect());
            return false;
          },
        },
      }),
    ];
  },
});
