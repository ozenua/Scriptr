import type { EditorBridge } from "@10play/tentap-editor";

/**
 * Runs a TipTap command chain inside the editor's WebView without focusing it.
 * TenTap's own commands call `focus()`, which brings the keyboard back up; the
 * format and scripture trays sit where the keyboard was, so they go through here.
 * TipTap keeps its editor instance on the `.ProseMirror` element.
 */
export function run(editor: EditorBridge, chain: string) {
  editor.injectJS(`(function(){var d=document.querySelector('.ProseMirror');var e=d&&d.editor;if(!e)return;e.chain()${chain}.run();})();true;`);
}

export const cmd = {
  bold: ".toggleBold()",
  italic: ".toggleItalic()",
  underline: ".toggleUnderline()",
  strike: ".toggleStrike()",
  bullet: ".toggleBulletList()",
  ordered: ".toggleOrderedList()",
  tasks: ".toggleTaskList()",
  quote: ".toggleBlockquote()",
  clear: ".unsetAllMarks().clearNodes()",
  body: ".setParagraph()",
  heading: (level: 1 | 2 | 3) => `.setHeading({level:${level}})`,
  link: (href: string) => (href ? `.extendMarkRange('link').setLink({href:${JSON.stringify(href)}})` : ".extendMarkRange('link').unsetLink()"),
  /** Types a word at the cursor, with a space before it unless one is already there. */
  word: (text: string) =>
    `.insertContent((function(){var f=e.state.selection.from;var b=f>1?e.state.doc.textBetween(f-1,f,'\\n','\\n'):'';return (b&&!/\\s/.test(b)?' ':'')+${JSON.stringify(text)}+' ';})())`,
  insert: (content: unknown) => `.insertContent(${JSON.stringify(content)})`,
  /** Adds block content after the top-level block the cursor is in, so it never splits a sentence. */
  after: (content: unknown) => `.insertContentAt(e.state.selection.$from.depth?e.state.selection.$from.after(1):e.state.selection.from,${JSON.stringify(content)})`,
  /** Adds content after everything else in the note, e.g. a transcript. */
  append: (content: unknown) => `.insertContentAt(e.state.doc.content.size,${JSON.stringify(content)})`,
};
