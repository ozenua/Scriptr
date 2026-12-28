"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Tag, X } from "lucide-react";
import { addTopicToNote, removeTopicFromNote } from "@/app/actions/topics";
import type { Topic } from "@/lib/types";

export function TopicsField({ noteId, all, initial }: { noteId: string; all: Topic[]; initial: Topic[] }) {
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
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <Tag className="size-4 text-muted" aria-hidden />
      {topics.map((t) => (
        <span key={t.id} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface py-0.5 pr-1 pl-2.5 text-xs">
          <Link href={`/topics/${t.id}`} className="hover:underline">{t.name}</Link>
          <button
            type="button"
            aria-label={`Remove topic ${t.name}`}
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
      <label htmlFor={`${listId}-input`} className="sr-only">Add a topic</label>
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
        placeholder={topics.length ? "Add topic" : "Add topics, e.g. Faith, Prayer"}
        className="h-7 min-w-36 flex-1 bg-transparent text-sm placeholder:text-muted focus:outline-none"
      />
      <datalist id={listId}>
        {all.filter((t) => !topics.some((x) => x.id === t.id)).map((t) => (
          <option key={t.id} value={t.name} />
        ))}
      </datalist>
    </div>
  );
}
