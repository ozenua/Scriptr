"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Button, cx } from "@/components/ui";
import type {
  Insight, InsightScope, NoteSummary, SeriesSummary, SourcedItem, TopicSummary,
} from "@/lib/ai/schema";
import { useInsight } from "./use-insight";

type Titles = Record<string, string>;

const fmt = (iso: string) =>
  new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function Frame({
  title, scope, targetId, empty, autoKey, render,
}: {
  title: string;
  scope: InsightScope;
  targetId: string;
  empty: string;
  autoKey?: number;
  render: (content: unknown, insight: Insight) => ReactNode;
}) {
  const s = useInsight(scope, targetId, { autoKey });
  const i = s.insight;
  const has = !!i?.content;

  return (
    <section aria-labelledby={`ai-${scope}-${targetId}`} className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={`ai-${scope}-${targetId}`} className="flex min-w-0 flex-1 items-center gap-2 font-serif text-xl">
          <Sparkles className="size-4 shrink-0 text-accent" aria-hidden /> {title}
        </h2>
        {s.loaded && (
          <Button size="sm" variant={has ? "ghost" : "primary"} onClick={s.generate} disabled={s.running}>
            {s.running ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : has ? <RefreshCw className="size-3.5" aria-hidden /> : <Sparkles className="size-3.5" aria-hidden />}
            {s.running ? "Generating…" : has ? "Regenerate" : i?.status === "failed" ? "Try again" : "Generate"}
          </Button>
        )}
      </div>

      <div aria-live="polite" className="mt-1 space-y-2 text-xs text-muted">
        {s.running && <p>Reading your notes… You can keep working; this updates when it&apos;s ready.</p>}
        {!s.running && i?.status === "failed" && (
          <p className="flex items-start gap-1.5 text-danger">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {i.error ?? "Generation failed."} {has ? "The previous version is shown below." : ""}
          </p>
        )}
        {s.error && <p className="text-danger">{s.error}</p>}
        {!s.running && s.stale && has && (
          <p className="rounded-md bg-accent-soft px-2.5 py-1.5 text-ink-2">Your notes have changed since this was generated. Regenerate to include the changes.</p>
        )}
      </div>

      {!s.loaded ? (
        <div className="mt-3 space-y-2" aria-hidden>
          <div className="h-3 w-3/4 animate-pulse rounded bg-surface-2" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-surface-2" />
        </div>
      ) : has && i ? (
        <div className={cx("mt-3 space-y-4 text-[0.95rem] leading-relaxed", s.running && "opacity-60")}>
          {render(i.content, i)}
          <p className="border-t border-line pt-3 text-xs text-muted">
            AI summary of your notes{i.source_note_ids.length > 1 ? ` (${i.source_note_ids.length} notes)` : ""}
            {i.finished_at ? `, generated ${fmt(i.finished_at)}` : ""}. It can be wrong: check it against your notes and the Bible. Your notes are never changed.
          </p>
        </div>
      ) : (
        !s.running && i?.status !== "failed" && <p className="mt-2 text-sm text-muted">{empty}</p>
      )}
    </section>
  );
}

/* ---------- pieces ---------- */

function H({ children }: { children: ReactNode }) {
  return <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">{children}</h3>;
}

function Sources({ ids, titles }: { ids: string[]; titles: Titles }) {
  if (!ids.length) return null;
  return (
    <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
      {ids.map((id) => (
        <Link
          key={id}
          href={`/notes/${id}`}
          title={titles[id] ?? "Source note"}
          className="max-w-44 truncate rounded-full border border-line px-1.5 py-px text-[0.7rem] text-muted hover:border-line-strong hover:text-ink"
        >
          {titles[id] || "Untitled note"}
        </Link>
      ))}
    </span>
  );
}

function Items({ title, items, titles }: { title: string; items: SourcedItem[]; titles: Titles }) {
  if (!items.length) return null;
  return (
    <div>
      <H>{title}</H>
      <ul className="list-disc space-y-1.5 pl-5">
        {items.map((it, i) => (
          <li key={i}>
            {it.text}
            <Sources ids={it.sources} titles={titles} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Plain({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) {
  if (!items.length) return null;
  const L = ordered ? "ol" : "ul";
  return (
    <div>
      <H>{title}</H>
      <L className={cx("space-y-1.5 pl-5", ordered ? "list-decimal" : "list-disc")}>
        {items.map((t, i) => <li key={i}>{t}</li>)}
      </L>
    </div>
  );
}

function Scriptures({ title, items, titles }: { title: string; items: { key: string; label: string; why: string; sources?: string[] }[]; titles?: Titles }) {
  if (!items.length) return null;
  return (
    <div>
      <H>{title}</H>
      <ul className="space-y-1.5">
        {items.map((s) => (
          <li key={s.key}>
            <Link href={`/scriptures/${encodeURIComponent(s.key)}`} className="rounded bg-scripture-bg px-1 font-medium text-scripture underline-offset-2 hover:underline">
              {s.label}
            </Link>{" "}
            <span className="text-ink-2">{s.why}</span>
            {s.sources && titles ? <Sources ids={s.sources} titles={titles} /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Uncertain({ text }: { text: string | null }) {
  if (!text) return null;
  return <p className="rounded-md border border-line bg-surface-2 px-3 py-2 text-sm text-ink-2">Note: {text}</p>;
}

/* ---------- public panels ---------- */

export function NoteSummaryPanel({ noteId, isSermon, autoKey }: { noteId: string; isSermon: boolean; autoKey?: number }) {
  return (
    <Frame
      title={isSermon ? "Sermon summary" : "Study summary"}
      scope="note_summary"
      targetId={noteId}
      autoKey={autoKey}
      empty="Get the main points of this note as 3 to 5 bullets. The summary is stored separately and never changes your note."
      render={(c) => {
        const s = c as NoteSummary;
        return <Plain title="Main points" items={s.bullets ?? []} />;
      }}
    />
  );
}

export function SeriesSummaryPanel({ seriesId, titles }: { seriesId: string; titles: Titles }) {
  return (
    <Frame
      title="Series overview & key teachings"
      scope="series"
      targetId={seriesId}
      empty="Generate an overview drawn only from the sermons in this series. Every point links to the sermons it came from. Regenerate after adding sermons."
      render={(c) => {
        const s = c as SeriesSummary;
        return (
          <>
            <Uncertain text={s.uncertainty} />
            <div>
              <H>Overview</H>
              <p>
                {s.overview.text}
                <Sources ids={s.overview.sources} titles={titles} />
              </p>
            </div>
            <Items title="Main teachings" items={s.main_teachings} titles={titles} />
            <Items title="Recurring themes" items={s.recurring_themes} titles={titles} />
            <Scriptures title="Key scriptures" items={s.key_scriptures} titles={titles} />
            <Items title="Important lessons" items={s.lessons} titles={titles} />
            <Items title="How the sermons connect" items={s.relationships} titles={titles} />
            <Plain title="Reflection questions" items={s.reflection_questions} />
          </>
        );
      }}
    />
  );
}

export function TopicSummaryPanel({ topicId, topicName, titles }: { topicId: string; topicName: string; titles: Titles }) {
  return (
    <Frame
      title={`What your notes say about ${topicName}`}
      scope="topic"
      targetId={topicId}
      empty="Generate a summary across the notes tagged with this topic. Every point links to the notes it came from."
      render={(c) => {
        const s = c as TopicSummary;
        return (
          <>
            <Uncertain text={s.uncertainty} />
            <div>
              <H>Overview</H>
              <p>
                {s.overview.text}
                <Sources ids={s.overview.sources} titles={titles} />
              </p>
            </div>
            <Items title="Teachings" items={s.teachings} titles={titles} />
            <Scriptures title="Scriptures" items={s.scriptures} titles={titles} />
            <Plain title="Reflection questions" items={s.reflection_questions} />
          </>
        );
      }}
    />
  );
}
