import { CoreBridge, PlaceholderBridge, RichText, TenTapStartKit, useBridgeState, useEditorBridge, type EditorBridge } from "@10play/tentap-editor";
import type { TiptapDoc } from "@shared/types";
import { useEffect, useRef } from "react";
import { highlightScript, SCRIPTURE_CSS, tappedRef } from "~/lib/scripture-highlight";

/** Styles for the text inside the editor, matching the Figma editor (17/27 body, semibold headings). */
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Rethink+Sans:wght@400;500;600;700&display=swap');
  * { font-family: 'Rethink Sans', -apple-system, system-ui, sans-serif; }
  body { margin: 0; padding: 0; background: transparent; }
  .ProseMirror { font-size: 16px; line-height: 1.65; color: #1a1a1a; letter-spacing: -0.32px; padding: 0 0 24px; outline: none; caret-color: #ff7c50; }
  .ProseMirror p { margin: 0 0 12px; }
  .ProseMirror h1, .ProseMirror h2, .ProseMirror h3 { color: #000; font-weight: 600; margin: 18px 0 8px; letter-spacing: -0.4px; }
  .ProseMirror h1 { font-size: 24px; line-height: 1.25; }
  .ProseMirror h2 { font-size: 20px; line-height: 1.3; }
  .ProseMirror h3 { font-size: 17px; line-height: 1.4; }
  .ProseMirror ul, .ProseMirror ol { padding-left: 22px; margin: 0 0 12px; }
  .ProseMirror li p { margin: 0 0 4px; }
  .ProseMirror li::marker { color: #8a8a8a; }
  .ProseMirror blockquote { border-left: 3px solid #ececec; margin: 0 0 12px; padding-left: 12px; color: #5c6570; }
  .ProseMirror mark { background: #fff3b0; color: inherit; border-radius: 3px; padding: 0 2px; }
  .ProseMirror a { color: #c4421d; }
  .ProseMirror code { background: #f2f2f2; border-radius: 4px; padding: 1px 4px; font-family: ui-monospace, Menlo, monospace; font-size: 15px; }
  /* Checklist: rounded boxes that fill coral when ticked; done items are struck through in grey. */
  .ProseMirror ul[data-type="taskList"] { padding-left: 0; list-style: none; }
  .ProseMirror ul[data-type="taskList"] li { display: flex; gap: 10px; align-items: flex-start; margin-bottom: 6px; }
  .ProseMirror ul[data-type="taskList"] li > label { flex: none; margin-top: 3px; }
  .ProseMirror ul[data-type="taskList"] li > div { flex: 1; }
  .ProseMirror ul[data-type="taskList"] li > div p { margin: 0; }
  .ProseMirror ul[data-type="taskList"] input { -webkit-appearance: none; appearance: none; width: 20px; height: 20px; margin: 0; border: 1.5px solid #c9c9c9; border-radius: 6px; background: #fff; display: block; }
  .ProseMirror ul[data-type="taskList"] input:checked { background: #ff7c50 url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'><path d='M5 10.5l3.2 3L15 7' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg>") center/14px no-repeat; border-color: #ff7c50; }
  .ProseMirror ul[data-type="taskList"] li[data-checked="true"] > div { color: #a0a0a0; text-decoration: line-through; }
  .ProseMirror p.is-editor-empty:first-child::before { color: #a0a0a0; }
${SCRIPTURE_CSS}`;

export function useBodyEditor(initial: TiptapDoc, placeholder: string, onChange: (doc: TiptapDoc) => void) {
  const latest = useRef(onChange);
  latest.current = onChange;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editor = useEditorBridge({
    initialContent: initial,
    autofocus: false,
    avoidIosKeyboard: true,
    dynamicHeight: true,
    bridgeExtensions: [
      ...TenTapStartKit,
      CoreBridge.configureCSS(CSS),
      PlaceholderBridge.configureExtension({ placeholder }),
    ],
    onChange: () => {
      // Read the document shortly after typing pauses, then hand it to autosave.
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(async () => {
        const doc = (await editor.getJSON()) as TiptapDoc;
        editor.injectJS(highlightScript(doc));
        latest.current(doc);
      }, 250);
    },
  });
  const { isReady } = useBridgeState(editor);
  // Colour the references already in the note once the editor has loaded.
  const initialDoc = useRef(initial);
  useEffect(() => {
    if (isReady) editor.injectJS(highlightScript(initialDoc.current));
  }, [isReady, editor]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return editor;
}

/** The editor. `onRef` gets the key of a scripture reference the user taps. */
export function BodyEditor({ editor, onRef }: { editor: EditorBridge; onRef?: (key: string) => void }) {
  return (
    <RichText
      editor={editor}
      style={{ backgroundColor: "transparent" }}
      exclusivelyUseCustomOnMessage={false}
      onMessage={(e) => {
        const key = tappedRef(e.nativeEvent.data);
        if (key) onRef?.(key);
      }}
    />
  );
}
