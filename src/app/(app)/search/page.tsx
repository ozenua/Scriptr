import Link from "next/link";
import type { Metadata } from "next";
import { Search } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { noteCards } from "@/lib/queries";
import { NoteGrid } from "@/components/note-card";
import { ScriptureChip } from "@/components/scripture/scripture-chip";
import { EmptyState, PageHeader, inputClass, cx } from "@/components/ui";
import { findScriptureRefs, parseSingleRef, refKey } from "@/lib/scripture/parse";

export const metadata: Metadata = { title: "Search" };

type SP = { q?: string; type?: string; series?: string; topic?: string; minister?: string; scripture?: string; from?: string; to?: string };

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function SearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const q = (sp.q ?? "").trim().slice(0, 200);

  // A query that is itself a reference ("John 3:16") searches by passage.
  const qRef = q ? (findScriptureRefs(q)[0] ?? null) : null;
  const qIsRef = !!qRef && qRef.start === 0 && qRef.end >= q.replace(/[.\s]+$/, "").length;
  const scriptureInput = sp.scripture?.trim() ?? "";
  const scriptureRef = scriptureInput ? parseSingleRef(scriptureInput) : qIsRef ? qRef!.ref : null;
  const scriptureKey = scriptureRef ? refKey(scriptureRef) : null;

  const [seriesRes, topicsRes] = await Promise.all([
    supabase.from("series").select("id, title").order("title"),
    // Tags only live on study notes; sermon topics from before are kept but not offered.
    supabase.from("note_topics").select("topics(id, name), notes!inner(note_type)").eq("notes.note_type", "study"),
  ]);
  const tagMap = new Map<string, { id: string; name: string }>();
  for (const r of (topicsRes.data ?? []) as { topics: unknown }[]) {
    const t = (Array.isArray(r.topics) ? r.topics[0] : r.topics) as { id: string; name: string } | null;
    if (t) tagMap.set(t.id, t);
  }
  const tags = [...tagMap.values()].sort((a, b) => a.name.localeCompare(b.name));
  const tagFilter = sp.topic && UUID.test(sp.topic) ? sp.topic : null;
  const hasFilter = !!(q || sp.type || sp.series || sp.topic || sp.minister || scriptureInput || sp.from || sp.to);

  let results: Awaited<ReturnType<typeof noteCards>> = [];
  let error: string | null = null;
  if (hasFilter) {
    const { data, error: e } = await supabase.rpc("search_notes", {
      q: qIsRef ? null : q || null,
      // A tag filter means study notes only.
      p_note_type: tagFilter ? "study" : sp.type === "sermon" || sp.type === "study" ? sp.type : null,
      p_series: sp.series && UUID.test(sp.series) ? sp.series : null,
      p_topic: tagFilter,
      p_minister: sp.minister?.trim() || null,
      p_scripture: scriptureKey,
      p_from: sp.from && DATE.test(sp.from) ? sp.from : null,
      p_to: sp.to && DATE.test(sp.to) ? sp.to : null,
      p_limit: 100,
    });
    if (e) error = e.message;
    const rows = (data ?? []) as { id: string; snippet: string }[];
    const cards = await noteCards(supabase, { ids: rows.map((r) => r.id), limit: 100 });
    const byId = new Map(cards.map((c) => [c.id, c]));
    results = rows.map((r) => byId.get(r.id)).filter(Boolean).map((c, i) => ({ ...c!, snippet: rows[i].snippet ?? c!.snippet }));
  }
  const needle = q.toLowerCase();
  const seriesHits = q && !qIsRef ? (seriesRes.data ?? []).filter((s) => s.title.toLowerCase().includes(needle)) : [];
  const topicHits = q && !qIsRef ? tags.filter((t) => t.name.toLowerCase().includes(needle)) : [];
  const sermons = results.filter((r) => r.note_type === "sermon");
  const studies = results.filter((r) => r.note_type === "study");

  return (
    <div>
      <PageHeader title="Search" />
      <form className="space-y-3" role="search">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <label htmlFor="q" className="sr-only">Search</label>
          <input id="q" name="q" defaultValue={q} autoFocus placeholder="Titles, notes, ministers, or a passage like Romans 8" className={cx(inputClass, "h-11 pl-9 text-base")} />
        </div>
        <details open={hasFilter && !q} className="rounded-lg border border-line bg-surface">
          <summary className="cursor-pointer px-4 py-2 text-sm text-ink-2">Filters</summary>
          <div className="grid gap-3 border-t border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Sel name="type" label="Note type" value={sp.type} options={[["sermon", "Sermons"], ["study", "Bible studies"]]} />
            <Sel name="series" label="Series" value={sp.series} options={(seriesRes.data ?? []).map((s) => [s.id, s.title])} />
            <Sel name="topic" label="Study tag" value={sp.topic} options={tags.map((t) => [t.id, t.name])} />
            <Txt name="minister" label="Minister" value={sp.minister} />
            <Txt name="scripture" label="Scripture" value={sp.scripture} placeholder="e.g. John 3" />
            <Txt name="from" label="From" value={sp.from} type="date" />
            <Txt name="to" label="To" value={sp.to} type="date" />
            <div className="flex items-end gap-2">
              <button className="h-9 rounded-md bg-accent px-4 text-sm font-medium text-accent-ink">Apply</button>
              <Link href="/search" className="h-9 px-2 text-sm leading-9 text-muted hover:text-ink">Reset</Link>
            </div>
          </div>
        </details>
      </form>

      <div className="mt-8 space-y-10">
        {error ? <p className="text-sm text-danger">Search failed: {error}</p> : null}
        {scriptureInput && !scriptureRef ? <p className="text-sm text-danger">“{scriptureInput}” isn&apos;t a reference we recognise.</p> : null}
        {!hasFilter ? (
          <EmptyState icon={<Search className="size-5" />} title="Search your journal">
            Try a phrase from a sermon, a minister&apos;s name, or a passage. Searching <em>Romans 8</em> finds every note that
            references that chapter.
          </EmptyState>
        ) : results.length + seriesHits.length + topicHits.length === 0 && !error ? (
          <p className="text-muted">No matches. Try fewer words or remove a filter.</p>
        ) : null}

        {scriptureKey ? (
          <div className="flex items-center gap-3 text-sm text-muted">Passage: <ScriptureChip refKey={scriptureKey} /></div>
        ) : null}
        {seriesHits.length || topicHits.length ? (
          <section className="grid gap-6 sm:grid-cols-2">
            {seriesHits.length ? (
              <div>
                <h2 className="mb-2 text-sm font-medium text-muted">Series</h2>
                <ul className="space-y-1">{seriesHits.map((s) => <li key={s.id}><Link href={`/series/${s.id}`} className="text-accent hover:underline">{s.title}</Link></li>)}</ul>
              </div>
            ) : null}
            {topicHits.length ? (
              <div>
                <h2 className="mb-2 text-sm font-medium text-muted">Study tags</h2>
                <div className="flex flex-wrap gap-2">{topicHits.map((t) => <Link key={t.id} href={`/search?topic=${t.id}`} className="rounded-full border border-line bg-surface px-3 py-1 text-sm hover:border-accent">{t.name}</Link>)}</div>
              </div>
            ) : null}
          </section>
        ) : null}
        {sermons.length ? <section><h2 className="mb-3 font-semibold text-xl">Sermons <span className="text-base text-muted">{sermons.length}</span></h2><NoteGrid notes={sermons} /></section> : null}
        {studies.length ? <section><h2 className="mb-3 font-semibold text-xl">Bible studies <span className="text-base text-muted">{studies.length}</span></h2><NoteGrid notes={studies} /></section> : null}
      </div>
    </div>
  );
}

function Sel({ name, label, value, options }: { name: string; label: string; value?: string; options: string[][] }) {
  return (
    <div>
      <label htmlFor={`f-${name}`} className="mb-1 block text-xs text-muted">{label}</label>
      <select id={`f-${name}`} name={name} defaultValue={value ?? ""} className={cx(inputClass, "h-9")}>
        <option value="">Any</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}
function Txt({ name, label, value, type = "text", placeholder }: { name: string; label: string; value?: string; type?: string; placeholder?: string }) {
  return (
    <div>
      <label htmlFor={`f-${name}`} className="mb-1 block text-xs text-muted">{label}</label>
      <input id={`f-${name}`} name={name} type={type} defaultValue={value ?? ""} placeholder={placeholder} className={cx(inputClass, "h-9")} />
    </div>
  );
}
