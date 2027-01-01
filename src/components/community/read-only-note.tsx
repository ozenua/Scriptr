"use client";

import { cleanForWeb } from "@/lib/notes/clean";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import UnderlineExt from "@tiptap/extension-underline";
import HighlightExt from "@tiptap/extension-highlight";
import LinkExt from "@tiptap/extension-link";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { ScriptureHighlight } from "@/components/editor/scripture-extension";
import type { TiptapDoc } from "@/lib/types";

/** A note someone shared with a group: same formatting and scripture highlighting, not editable. */
export function ReadOnlyNote({ content }: { content: TiptapDoc }) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      UnderlineExt,
      HighlightExt,
      LinkExt.configure({ openOnClick: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      ScriptureHighlight,
    ],
    content: cleanForWeb(content),
    editorProps: { attributes: { class: "note-editor", "aria-label": "Shared note", "aria-readonly": "true" } },
  });
  return <EditorContent editor={editor} />;
}
