"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Copy } from "lucide-react";
import { usePrefs } from "@/components/prefs";
import { loadPassage, loadVersions, resolveBible, type PassageResult, type Version } from "@/components/scripture/bible-client";


/** SCRIPTURES / passage (mobile design): title with the version pill, then the text on a dark card. */
export function PassageView({ refKey, title, chapterKey }: { refKey: string; title: string; chapterKey: string | null }) {
  const { prefs } = usePrefs();
  const [bible, setBible] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [data, setData] = useState<PassageResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadVersions().then((v) => setVersions(v.versions ?? []));
    resolveBible(prefs.default_bible_version).then((id) => setBible((b) => b ?? id ?? ""));
  }, [prefs.default_bible_version]);
  useEffect(() => {
    if (bible === null) return;
    let live = true;
    setData(null);
    setError(null);
    loadPassage(refKey, bible || null).then((d) => live && setData(d)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [refKey, bible]);

  const copy = async () => {
    if (!data) return;
    await navigator.clipboard.writeText(`${data.text.replace(/\s*\[\d+\]\s*/g, " ").trim()}\n— ${data.reference} (${data.abbreviation})`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[28px] leading-tight font-bold">{title}</h1>
        <label className="relative inline-flex h-9 shrink-0 items-center rounded-full bg-surface pr-8 pl-3 text-[13px] font-medium">
          <span className="sr-only">Translation</span>
          <select value={bible ?? ""} onChange={(e) => setBible(e.target.value)} disabled={!versions.length} className="max-w-28 appearance-none truncate bg-transparent focus:outline-none">
            {versions.map((v) => <option key={v.id} value={v.id}>{v.abbreviation}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 size-3.5 text-ink-secondary" aria-hidden />
        </label>
      </div>
      <div className="rounded-[24px] bg-inverse p-5 text-on-inverse">
        {error ? (
          <p className="text-sm text-danger">{error}</p>
        ) : !data ? (
          <div className="space-y-2">{[95, 100, 80].map((w, i) => <div key={i} className="h-4 animate-pulse rounded bg-on-inverse/15" style={{ width: `${w}%` }} />)}</div>
        ) : (
          <p className="max-w-prose text-[17px] leading-[1.55] whitespace-pre-wrap">
            {data.text.split(/(\[\d+\])/g).map((p, i) =>
              /^\[\d+\]$/.test(p) ? <sup key={i} className="mr-0.5 text-[0.6em] font-medium text-coral">{p.slice(1, -1)}</sup> : p,
            )}
          </p>
        )}
        <div className="mt-4 flex items-center gap-4 text-[13px]">
          <button type="button" disabled={!data} onClick={copy} className="inline-flex items-center gap-1.5 text-on-inverse/60 hover:text-on-inverse disabled:opacity-40">
            {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />} {copied ? "Copied" : "Copy"}
          </button>
          {data?.copyright ? <span className="min-w-0 flex-1 truncate text-on-inverse/40">{data.copyright}</span> : <span className="flex-1" />}
          {chapterKey ? <Link href={`/scriptures/${encodeURIComponent(chapterKey)}`} className="shrink-0 font-medium text-coral hover:underline">Read chapter</Link> : null}
        </div>
      </div>
    </section>
  );
}
