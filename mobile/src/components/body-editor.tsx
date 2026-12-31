import { CoreBridge, PlaceholderBridge, RichText, TenTapStartKit, useEditorBridge, type EditorBridge } from "@10play/tentap-editor";
import type { TiptapDoc } from "@shared/types";
import { useEffect, useRef } from "react";

/** Styles for the text inside the editor, matching the Figma editor (17/27 body, semibold headings). */
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Rethink+Sans:wght@400;500;600;700&display=swap');
  * { font-family: 'Rethink Sans', -apple-system, system-ui, sans-serif; }
  body { margin: 0; padding: 0; background: transparent; }
  .ProseMirror { font-size: 17px; line-height: 27px; color: #1f2328; letter-spacing: -0.34px; padding: 0 0 24px; outline: none; }
  .ProseMirror p { margin: 0 0 12px; }
  .ProseMirror h1, .ProseMirror h2, .ProseMirror h3 { color: #000; font-weight: 600; margin: 18px 0 8px; letter-spacing: -0.4px; }
  .ProseMirror h1 { font-size: 24px; line-height: 31px; }
  .ProseMirror h2 { font-size: 21px; line-height: 28px; }
  .ProseMirror h3 { font-size: 18px; line-height: 26px; }
  .ProseMirror ul, .ProseMirror ol { padding-left: 22px; margin: 0 0 12px; }
  .ProseMirror li p { margin: 0 0 4px; }
  .ProseMirror li::marker { color: #5c6570; }
  .ProseMirror blockquote { border-left: 3px solid #ececec; margin: 0 0 12px; padding-left: 12px; color: #5c6570; }
  .ProseMirror mark { background: #fff3b0; color: inherit; border-radius: 3px; padding: 0 2px; }
  .ProseMirror a { color: #c4421d; }
  .ProseMirror code { background: #f2f2f2; border-radius: 4px; padding: 1px 4px; font-family: ui-monospace, Menlo, monospace; font-size: 15px; }
  .ProseMirror ul[data-type="taskList"] { padding-left: 2px; list-style: none; }
  .ProseMirror ul[data-type="taskList"] li { display: flex; gap: 8px; align-items: flex-start; }
  .ProseMirror ul[data-type="taskList"] input { accent-color: #ff7c50; width: 18px; height: 18px; margin-top: 4px; }
  .ProseMirror p.is-editor-empty:first-child::before { color: #9aa1a9; }
`;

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
        latest.current((await editor.getJSON()) as TiptapDoc);
      }, 400);
    },
  });
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return editor;
}

export function BodyEditor({ editor }: { editor: EditorBridge }) {
  return <RichText editor={editor} style={{ backgroundColor: "transparent" }} />;
}
