"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, X } from "lucide-react";
import { formatRef, parseRefKey } from "@/lib/scripture/parse";
import { usePrefs } from "@/components/prefs";
import { loadPassage, loadVersions, resolveBible, type PassageResult, type Version } from "./bible-client";

interface Props {
  refKey: string;
  anchor: DOMRect | null;
  onClose: () => void;
  source?: { id: string; title: string } | null;
  /** Desktop (1280 and up): sits in the editor's right column instead of floating. */
  docked?: boolean;
}

/**
 * Contextual passage view (PRD 8.4). Changing the translation only changes what
 * is displayed; the reference stored in the note is untouched (PRD 8.5).
 */
export function PassagePopover({ refKey, anchor, onClose, source, docked }: Props) {
  const { prefs } = usePrefs();
  const [bible, setBible] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [data, setData] = useState<PassageResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const ref = parseRefKey(refKey);

  useEffect(() => {
    loadVersions().then((v) => setVersions(v.versions ?? []));
    resolveBible(prefs.default_bible_version).then((id) => setBible((b) => b ?? id ?? ""));
  }, [prefs.default_bible_version]);

  useEffect(() => {
    if (bible === null) return;
    let live = true;
    setData(null);
    setError(null);
    loadPassage(refKey, bible || null)
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [refKey, bible]);

  useEffect(() => {
    if (docked) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.("[data-ref]")) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    box.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [onClose, docked]);

  useLayoutEffect(() => {
    if (docked || !anchor || window.innerWidth < 640) return setPos(null);
    const w = 400;
    const h = box.current?.offsetHeight ?? 320;
    let top = anchor.bottom + 8;
    if (top + h > window.innerHeight - 12) top = Math.max(12, anchor.top - h - 8);
    const left = Math.min(Math.max(12, anchor.left), window.innerWidth - w - 12);
    setPos({ top, left });
  }, [anchor, data, error, docked]);

  async function copy() {
    if (!data) return;
    const label = `${data.reference}${data.abbreviation ? ` (${data.abbreviation})` : ""}`;
    await navigator.clipboard.writeText(`${data.text.replace(/\s*\[\d+\]\s*/g, " ").trim()}\n— ${label}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const title = ref ? formatRef(ref) : refKey;

  if (docked) {
    return (
      <section aria-label={`${title} passage`} className="rounded-xl bg-slab text-slab-ink">
        <div className="flex items-center gap-2 px-5 pt-5">
          <h2 className="min-w-0 flex-1 truncate text-lg font-bold text-white dark:text-slab-ink">{title}</h2>
          <label className="sr-only" htmlFor="bible-version-docked">Translation</label>
          <select
            id="bible-version-docked"
            value={bible ?? ""}
            onChange={(e) => setBible(e.target.value)}
            className="h-8 max-w-28 rounded-full border-0 bg-white/10 px-3 text-xs text-slab-ink"
            disabled={!versions.length}
          >
            {versions.length ? (
              versions.map((v) => <option key={v.id} value={v.id} title={v.name}>{v.abbreviation}</option>)
            ) : (
              <option value={bible ?? ""}>{data?.abbreviation || "Version"}</option>
            )}
          </select>
          <button onClick={onClose} className="grid size-8 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Close passage">
            <X className="size-4" />
          </button>
        </div>
        <div className="max-h-[calc(100dvh-320px)] min-h-24 overflow-y-auto px-5 py-4">
          {error ? (
            <p className="text-sm">{error} Your note is unaffected.</p>
          ) : !data ? (
            <div className="space-y-2" aria-busy>
              {[90, 100, 75, 85].map((w, i) => <div key={i} className="h-3.5 animate-pulse rounded bg-white/10" style={{ width: `${w}%` }} />)}
            </div>
          ) : (
            <blockquote className="text-[1.05rem] leading-relaxed whitespace-pre-wrap">
              {data.text.split(/(\[\d+\])/g).map((part, i) =>
                /^\[\d+\]$/.test(part) ? (
                  <sup key={i} className="mr-0.5 text-[0.65em] font-semibold text-slab-verse">{part.slice(1, -1)}</sup>
                ) : (
                  part
                ),
              )}
              <cite className="mt-3 block text-xs not-italic opacity-70">
                {data.reference}
                {data.abbreviation ? ` (${data.abbreviation})` : ""}
              </cite>
            </blockquote>
          )}
          {data?.copyright ? <p className="mt-3 text-[11px] leading-snug opacity-60">{data.copyright}</p> : null}
        </div>
        <div className="flex items-center gap-1 border-t border-white/10 px-3 py-2 text-sm">
          <button onClick={copy} disabled={!data} className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 hover:bg-white/10 disabled:opacity-40">
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? "Copied" : "Copy"}
          </button>
          <Link href={`/scriptures/${encodeURIComponent(refKey)}`} className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 hover:bg-white/10">
            <ExternalLink className="size-4" /> All notes
          </Link>
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20 sm:hidden" aria-hidden onClick={onClose} />
      <div
        ref={box}
        role="dialog"
        aria-label={`${title} passage`}
        tabIndex={-1}
        style={pos ? { top: pos.top, left: pos.left } : undefined}
        className={
          pos
            ? "fixed z-50 w-[400px] rounded-xl border border-line bg-surface shadow-2xl outline-none"
            : "fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] rounded-t-2xl border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none"
        }
      >
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <h2 className="min-w-0 flex-1 truncate font-semibold text-lg">{title}</h2>
          <label className="sr-only" htmlFor="bible-version">Translation</label>
          <select
            id="bible-version"
            value={bible ?? ""}
            onChange={(e) => setBible(e.target.value)}
            className="h-8 max-w-32 rounded-md border border-line-strong bg-surface px-2 text-xs"
            disabled={!versions.length}
          >
            {versions.length ? (
              versions.map((v) => (
                <option key={v.id} value={v.id} title={v.name}>
                  {v.abbreviation}
                </option>
              ))
            ) : (
              <option value={bible ?? ""}>{data?.abbreviation || "Version"}</option>
            )}
          </select>
          <button onClick={onClose} className="grid size-8 place-items-center rounded-md text-muted hover:bg-surface-2" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>

        <div className="max-h-[50dvh] overflow-y-auto px-4 py-4 sm:max-h-72">
          {error ? (
            <div className="space-y-2 text-sm">
              <p className="text-danger">{error}</p>
              <p className="text-muted">Your note is unaffected. You can still correct or remove this reference.</p>
            </div>
          ) : !data ? (
            <div className="space-y-2" aria-busy>
              {[90, 100, 75, 85].map((w, i) => (
                <div key={i} className="h-3.5 animate-pulse rounded bg-surface-2" style={{ width: `${w}%` }} />
              ))}
            </div>
          ) : (
            <p className="font-semibold text-[1.05rem] leading-relaxed whitespace-pre-wrap text-ink">
              {data.text.split(/(\[\d+\])/g).map((part, i) =>
                /^\[\d+\]$/.test(part) ? (
                  <sup key={i} className="mr-0.5 font-sans text-[0.65em] font-medium text-scripture">
                    {part.slice(1, -1)}
                  </sup>
                ) : (
                  part
                ),
              )}
            </p>
          )}
          {data?.copyright ? <p className="mt-3 text-[11px] leading-snug text-muted">{data.copyright}</p> : null}
        </div>

        <div className="flex items-center gap-2 border-t border-line px-3 py-2 text-sm">
          <button onClick={copy} disabled={!data} className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-ink-2 hover:bg-surface-2 disabled:opacity-40">
            {copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />}
            {copied ? "Copied" : "Copy"}
          </button>
          <Link href={`/scriptures/${encodeURIComponent(refKey)}`} className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-ink-2 hover:bg-surface-2">
            <ExternalLink className="size-4" /> All notes
          </Link>
          {source ? (
            <Link href={`/notes/${source.id}`} className="ml-auto max-w-40 truncate text-xs text-muted hover:text-ink" title={source.title}>
              From: {source.title}
            </Link>
          ) : null}
        </div>
      </div>
    </>
  );
}
