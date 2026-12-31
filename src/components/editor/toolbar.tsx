"use client";

import type { Editor } from "@tiptap/react";
import {
  BookMarked, Bold, Mic, Heading1, Heading2, Heading3, Highlighter, Italic, Link2, List, ListChecks, ListOrdered, Quote, Redo2, Underline, Undo2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button, cx, inputClass } from "@/components/ui";

/** Opens the inline link editor under the toolbar (window.prompt isn't available in every browser or installed app). */
export function promptLink(editor: Editor) {
  window.dispatchEvent(new CustomEvent("scriptr:link", { detail: editor.getAttributes("link").href ?? "" }));
}

function applyLink(editor: Editor, url: string) {
  const v = url.trim();
  if (!v || v === "https://") {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    return true;
  }
  const href = /^[a-z]+:/i.test(v) ? v : `https://${v}`;
  if (!/^(https?:|mailto:)/i.test(href)) return false;
  editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  return true;
}

export function Toolbar({ editor, children }: { editor: Editor | null; children?: React.ReactNode }) {
  const [link, setLink] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    const open = (e: Event) => {
      setBad(false);
      setLink(((e as CustomEvent<string>).detail as string) || "https://");
    };
    window.addEventListener("scriptr:link", open);
    return () => window.removeEventListener("scriptr:link", open);
  }, []);
  if (!editor) return <div className="h-11" />;
  const submitLink = () => {
    if (link === null) return;
    if (applyLink(editor, link)) setLink(null);
    else setBad(true);
  };
  const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const items: ({ icon: typeof Bold; label: string; key?: string; active?: boolean; run: () => void; disabled?: boolean } | "sep")[] = [
    { icon: Bold, label: "Bold", key: `${mod}B`, active: editor.isActive("bold"), run: () => editor.chain().focus().toggleBold().run() },
    { icon: Italic, label: "Italic", key: `${mod}I`, active: editor.isActive("italic"), run: () => editor.chain().focus().toggleItalic().run() },
    { icon: Underline, label: "Underline", key: `${mod}U`, active: editor.isActive("underline"), run: () => editor.chain().focus().toggleUnderline().run() },
    { icon: Highlighter, label: "Highlight", key: `${mod}Shift+H`, active: editor.isActive("highlight"), run: () => editor.chain().focus().toggleHighlight().run() },
    "sep",
    { icon: Heading1, label: "Heading 1", key: `${mod}Alt+1`, active: editor.isActive("heading", { level: 1 }), run: () => editor.chain().focus().toggleHeading({ level: 1 }).run() },
    { icon: Heading2, label: "Heading 2", key: `${mod}Alt+2`, active: editor.isActive("heading", { level: 2 }), run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { icon: Heading3, label: "Heading 3", key: `${mod}Alt+3`, active: editor.isActive("heading", { level: 3 }), run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    "sep",
    { icon: List, label: "Bulleted list", key: `${mod}Shift+8`, active: editor.isActive("bulletList"), run: () => editor.chain().focus().toggleBulletList().run() },
    { icon: ListOrdered, label: "Numbered list", key: `${mod}Shift+9`, active: editor.isActive("orderedList"), run: () => editor.chain().focus().toggleOrderedList().run() },
    { icon: ListChecks, label: "Checklist", key: `${mod}Shift+7`, active: editor.isActive("taskList"), run: () => editor.chain().focus().toggleTaskList().run() },
    { icon: Quote, label: "Quote", key: `${mod}Shift+B`, active: editor.isActive("blockquote"), run: () => editor.chain().focus().toggleBlockquote().run() },
    { icon: Link2, label: "Link", key: `${mod}Shift+K`, active: editor.isActive("link"), run: () => promptLink(editor) },
    "sep",
    { icon: BookMarked, label: "Insert scripture", key: `${mod}K`, run: () => window.dispatchEvent(new CustomEvent("scriptr:add-scripture")) },
    { icon: Mic, label: "Record the sermon", run: () => window.dispatchEvent(new CustomEvent("scriptr:record")) },
    "sep",
    { icon: Undo2, label: "Undo", key: `${mod}Z`, run: () => editor.chain().focus().undo().run(), disabled: !editor.can().undo() },
    { icon: Redo2, label: "Redo", key: `${mod}Shift+Z`, run: () => editor.chain().focus().redo().run(), disabled: !editor.can().redo() },
  ];
  return (
    <div>
    <div className="flex items-center gap-1 lg:items-start">
    <div role="toolbar" aria-label="Formatting" className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto py-2 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible">
      {items.map((it, i) =>
        it === "sep" ? (
          <span key={i} className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden />
        ) : (
          <button
            key={it.label}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={it.run}
            disabled={it.disabled}
            aria-pressed={it.active ?? undefined}
            aria-label={it.label}
            title={it.key ? `${it.label} (${it.key})` : it.label}
            className={cx(
              "grid size-9 shrink-0 place-items-center rounded-xl disabled:opacity-30",
              it.active ? "bg-inverse text-on-inverse" : "text-ink-2 hover:bg-sunken",
            )}
          >
            <it.icon className="size-4" aria-hidden />
          </button>
        ),
      )}
    </div>
    {children}
    </div>
    {link !== null && (
      <form
        onSubmit={(e) => { e.preventDefault(); submitLink(); }}
        className="flex flex-wrap items-center gap-2 border-t border-line py-2"
      >
        <label htmlFor="link-url" className="sr-only">Link URL</label>
        <input
          id="link-url"
          autoFocus
          value={link}
          onChange={(e) => { setLink(e.target.value); setBad(false); }}
          onKeyDown={(e) => { if (e.key === "Escape") { setLink(null); editor.commands.focus(); } }}
          placeholder="https://"
          aria-invalid={bad || undefined}
          className={cx(inputClass, "h-8 min-w-0 flex-1")}
        />
        <Button type="submit" size="sm" variant="primary">Apply</Button>
        {editor.isActive("link") && (
          <Button type="button" size="sm" variant="ghost" onClick={() => { applyLink(editor, ""); setLink(null); }}>Remove</Button>
        )}
        <Button type="button" size="sm" variant="ghost" onClick={() => { setLink(null); editor.commands.focus(); }}>Cancel</Button>
        {bad && <p className="w-full text-xs text-danger">Use a web address (https://…) or an email link (mailto:…).</p>}
      </form>
    )}
    </div>
  );
}
