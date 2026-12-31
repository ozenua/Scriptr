"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Loader2, Plus, Sparkles, Tag, X } from "lucide-react";
import { addTopicToNote, removeTopicFromNote } from "@/app/actions/topics";
import { acceptSuggestedTopic, rejectSuggestedTopic } from "@/app/actions/ai";
import { useInsight } from "@/components/ai/use-insight";
import type { TopicSuggestions } from "@/lib/ai/schema";
import type { Topic } from "@/lib/types";

export function TopicsField({ noteId, all, initial, autoKey }: { noteId: string; all: Topic[]; initial: Topic[]; autoKey?: number }) {
  const [topics, setTopics] = useState(initial);
  const [value, setValue] = useState("");
  const [, start] = useTransition();
  const listId = `topics-${noteId}`;

  function add(name: string) {
    const n = name.trim();
    if (!n || topics.some((t) => t.name.toLowerCase() === n.toLowerCase())) return setValue("");
    setValue("");
    start(async () => {
      const t = await addTopicToNote(noteId, n);
      setTopics((ts) => (ts.some((x) => x.id === t.id) ? ts : [...ts, { id: t.id, name: t.name, description: null }]));
    });
  }

  return (
    <div className="mt-3">
    <div className="flex flex-wrap items-center gap-1.5">
      <Tag className="size-4 text-muted" aria-hidden />
      {topics.map((t) => (
        <span key={t.id} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface py-0.5 pr-1 pl-2.5 text-xs">
          <Link href={`/search?topic=${t.id}`} className="hover:underline" title={`Find study notes tagged ${t.name}`}>{t.name}</Link>
          <button
            type="button"
            aria-label={`Remove tag ${t.name}`}
            onClick={() => {
              setTopics((ts) => ts.filter((x) => x.id !== t.id));
              start(() => removeTopicFromNote(noteId, t.id));
            }}
            className="grid size-4 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <label htmlFor={`${listId}-input`} className="sr-only">Add a tag</label>
      <input
        id={`${listId}-input`}
        list={listId}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add(value);
          }
        }}
        onBlur={() => value.trim() && add(value)}
        placeholder={topics.length ? "Add tag" : "Add tags, e.g. Faith, Prayer"}
        className="h-7 min-w-36 flex-1 bg-transparent text-sm placeholder:text-muted focus:outline-none"
      />
      <datalist id={listId}>
        {all.filter((t) => !topics.some((x) => x.id === t.id)).map((t) => (
          <option key={t.id} value={t.name} />
        ))}
      </datalist>
    </div>
    <Suggestions
      noteId={noteId}
      autoKey={autoKey}
      onAccept={(t) => setTopics((ts) => (ts.some((x) => x.id === t.id) ? ts : [...ts, { id: t.id, name: t.name, description: null }]))}
      has={(name) => topics.some((t) => t.name.toLowerCase() === name.toLowerCase())}
    />
    </div>
  );
}

/** AI topic suggestions (PRD 10.5): the user accepts or turns each one down. */
function Suggestions({
  noteId, autoKey, onAccept, has,
}: {
  noteId: string;
  autoKey?: number;
  onAccept: (t: { id: string; name: string }) => void;
  has: (name: string) => boolean;
}) {
  const s = useInsight<TopicSuggestions>("note_topics", noteId, { autoKey });
  const [, start] = useTransition();
  const list = (s.insight?.content?.topics ?? []).filter((t) => !has(t.name));
  const drop = (name: string) =>
    s.setInsight((i) => (i?.content ? { ...i, content: { ...i.content, topics: i.content.topics.filter((t) => t.name !== name) } } : i));

  if (!s.loaded) return null;
  if (!list.length)
    return (
      <div className="mt-1.5 flex items-center gap-2 text-xs text-muted">
        <button
          type="button"
          onClick={s.generate}
          disabled={s.running}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-surface-2 hover:text-ink disabled:opacity-60"
        >
          {s.running ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Sparkles className="size-3" aria-hidden />}
          {s.running ? "Finding tags…" : "Suggest tags"}
        </button>
        {!s.running && (s.error || (s.insight?.status === "failed" && s.insight.error)) ? (
          <span className="text-danger">{s.error ?? s.insight?.error}</span>
        ) : null}
      </div>
    );

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5" aria-label="Suggested tags">
      <span className="inline-flex items-center gap-1 text-xs text-muted">
        <Sparkles className="size-3 text-accent" aria-hidden /> Suggested
      </span>
      {list.map((t) => (
        <span key={t.name} title={t.reason} className="inline-flex items-center rounded-full border border-dashed border-line-strong text-xs">
          <button
            type="button"
            aria-label={`Add suggested tag ${t.name}`}
            onClick={() => {
              drop(t.name);
              start(async () => onAccept(await acceptSuggestedTopic(noteId, t.name)));
            }}
            className="inline-flex items-center gap-1 rounded-l-full py-0.5 pr-1 pl-2 hover:bg-accent-soft hover:text-accent"
          >
            <Plus className="size-3" aria-hidden /> {t.name}
          </button>
          <button
            type="button"
            aria-label={`Dismiss suggested tag ${t.name}`}
            onClick={() => {
              drop(t.name);
              start(() => rejectSuggestedTopic(noteId, t.name));
            }}
            className="grid size-5 place-items-center rounded-r-full text-muted hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
    </div>
  );
}
