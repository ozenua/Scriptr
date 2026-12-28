"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { usePrefs } from "@/components/prefs";
import { loadPassage, loadVersions, resolveBible, type PassageResult, type Version } from "@/components/scripture/bible-client";
import { cx, inputClass } from "@/components/ui";

export function PassageView({ refKey }: { refKey: string }) {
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

  return (
    <section className="rounded-xl border border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3">
        <span className="flex-1 text-sm text-muted">{data?.abbreviation ? `${data.abbreviation} translation` : "Passage"}</span>
        <label htmlFor="pv-version" className="sr-only">Translation</label>
        <select id="pv-version" value={bible ?? ""} onChange={(e) => setBible(e.target.value)} className={cx(inputClass, "h-8 w-auto py-0")} disabled={!versions.length}>
          {versions.map((v) => <option key={v.id} value={v.id}>{v.abbreviation} · {v.name}</option>)}
        </select>
        <button
          disabled={!data}
          onClick={async () => {
            if (!data) return;
            await navigator.clipboard.writeText(`${data.text.replace(/\s*\[\d+\]\s*/g, " ").trim()}\n— ${data.reference} (${data.abbreviation})`);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm text-ink-2 hover:bg-surface-2 disabled:opacity-40"
        >
          {copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="px-5 py-5">
        {error ? (
          <p className="text-sm text-danger">{error}</p>
        ) : !data ? (
          <div className="space-y-2">{[95, 100, 80, 90, 60].map((w, i) => <div key={i} className="h-4 animate-pulse rounded bg-surface-2" style={{ width: `${w}%` }} />)}</div>
        ) : (
          <p className="max-w-prose font-serif text-lg leading-relaxed whitespace-pre-wrap">
            {data.text.split(/(\[\d+\])/g).map((p, i) =>
              /^\[\d+\]$/.test(p) ? <sup key={i} className="mr-0.5 font-sans text-[0.6em] font-medium text-scripture">{p.slice(1, -1)}</sup> : p,
            )}
          </p>
        )}
        {data?.copyright ? <p className="mt-4 text-xs text-muted">{data.copyright}</p> : null}
      </div>
    </section>
  );
}
