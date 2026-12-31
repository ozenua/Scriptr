import { findScriptureRefs, refKey } from "@shared/scripture/parse";
import type { TiptapDoc } from "@shared/types";

/** One reference inside a text block: [start, end, the matched text, its ref key]. */
type Range = [number, number, string, string];

const TEXTBLOCKS = new Set(["paragraph", "heading", "codeBlock"]);

/**
 * Scripture references per text block, in document order. Offsets count a
 * hard break as one character, matching how the WebView script walks the DOM.
 */
export function refRanges(doc: TiptapDoc): Range[][] {
  const blocks: Range[][] = [];
  const walk = (node: TiptapDoc) => {
    if (TEXTBLOCKS.has(node.type)) {
      if (node.type === "codeBlock") return void blocks.push([]);
      const text = (node.content ?? []).map((c) => (c.type === "text" ? (c.text ?? "") : "\n")).join("");
      blocks.push(findScriptureRefs(text).map((m) => [m.start, m.end, text.slice(m.start, m.end), refKey(m.ref)]));
      return;
    }
    node.content?.forEach(walk);
  };
  walk(doc);
  return blocks;
}

/**
 * Runs inside the editor's WebView. It paints the given ranges with the CSS
 * Custom Highlight API, so ProseMirror's DOM and the saved note are never
 * touched. A range is only painted if its text still matches, so stale data
 * from before the latest keystroke is skipped rather than misplaced.
 * Tapping a painted reference posts {scriptr: "ref", key} to the app.
 */
const INSTALL = `
(function () {
  if (window.__scripture) return;
  var data = [];
  var painted = [];
  var queued = false;
  function paint() {
    queued = false;
    if (!(window.CSS && CSS.highlights && window.Highlight)) return;
    var root = document.querySelector('.ProseMirror');
    if (!root) return;
    var blocks = root.querySelectorAll('p,h1,h2,h3,h4,h5,h6,pre');
    var ranges = [];
    painted = [];
    for (var i = 0; i < blocks.length && i < data.length; i++) {
      var refs = data[i];
      if (!refs || !refs.length) continue;
      var segs = [], off = 0, n;
      var w = document.createTreeWalker(blocks[i], NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      while ((n = w.nextNode())) {
        if (n.nodeType === 3) { segs.push([n, off]); off += n.length; }
        else if (n.nodeName === 'BR' && !n.classList.contains('ProseMirror-trailingBreak')) off += 1;
      }
      for (var r = 0; r < refs.length; r++) {
        var a = null, b = null;
        for (var j = 0; j < segs.length; j++) {
          var s = segs[j], end = s[1] + s[0].length;
          if (!a && refs[r][0] >= s[1] && refs[r][0] < end) a = [s[0], refs[r][0] - s[1]];
          if (!b && refs[r][1] > s[1] && refs[r][1] <= end) b = [s[0], refs[r][1] - s[1]];
        }
        if (!a || !b) continue;
        var range = document.createRange();
        range.setStart(a[0], a[1]);
        range.setEnd(b[0], b[1]);
        if (range.toString() === refs[r][2]) { ranges.push(range); painted.push([range, refs[r][3]]); }
      }
    }
    CSS.highlights.set('scripture', new (Function.prototype.bind.apply(Highlight, [null].concat(ranges)))());
  }
  document.addEventListener('click', function (ev) {
    var at = document.caretRangeFromPoint && document.caretRangeFromPoint(ev.clientX, ev.clientY);
    if (!at) return;
    for (var i = 0; i < painted.length; i++) {
      try {
        if (painted[i][0].comparePoint(at.startContainer, at.startOffset) === 0) {
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ scriptr: 'ref', key: painted[i][1] }));
          return;
        }
      } catch (e) {}
    }
  }, true);
  function queue() { if (!queued) { queued = true; requestAnimationFrame(paint); } }
  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, characterData: true });
  window.__scripture = function (next) { data = next; queue(); };
})();
`;

/** JavaScript to inject into the editor so the given document's references show in coral. */
export function highlightScript(doc: TiptapDoc): string {
  return `${INSTALL}window.__scripture(${JSON.stringify(refRanges(doc))});true;`;
}

/** Style for painted references: coral and underlined, as in the Figma editor. */
export const SCRIPTURE_CSS = `
  ::highlight(scripture) { color: #c4421d; text-decoration: underline; }
`;

/** A scripture reference the user tapped in the editor, or null for any other WebView message. */
export function tappedRef(data: string): string | null {
  if (!data.includes('"scriptr"')) return null;
  try {
    const m = JSON.parse(data) as { scriptr?: string; key?: string };
    return m.scriptr === "ref" && typeof m.key === "string" ? m.key : null;
  } catch {
    return null;
  }
}
