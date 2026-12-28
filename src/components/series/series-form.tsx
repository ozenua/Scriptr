"use client";

import { useState, useTransition } from "react";
import { createSeries, updateSeries } from "@/app/actions/series";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";
import type { Series } from "@/lib/types";

export function SeriesForm({ series, onDone, existingTitles = [] }: { series?: Series; onDone?: () => void; existingTitles?: string[] }) {
  const [error, setError] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const input = {
          title: String(f.get("title") ?? ""),
          description: String(f.get("description") ?? ""),
          start_date: String(f.get("start_date") ?? ""),
          end_date: String(f.get("end_date") ?? ""),
          cover_image: String(f.get("cover_image") ?? ""),
        };
        if (!input.title.trim()) return setError("Give the series a title.");
        if (input.start_date && input.end_date && input.end_date < input.start_date) return setError("The end date is before the start date.");
        // Duplicate names are allowed, but we say so once (PRD 23).
        const dup = existingTitles.some((t) => t.toLowerCase() === input.title.trim().toLowerCase() && t !== series?.title);
        if (dup && !warn) return setWarn(`You already have a series called “${input.title.trim()}”. Save again to create another.`);
        start(async () => {
          try {
            if (series) await updateSeries(series.id, input);
            else await createSeries(input, { redirectTo: true });
            onDone?.();
          } catch (err) {
            if ((err as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw err;
            setError((err as Error).message);
          }
        });
      }}
      className="space-y-4"
    >
      {error ? <Alert tone="error">{error}</Alert> : warn ? <Alert>{warn}</Alert> : null}
      <Field label="Title" htmlFor="s-title">
        <Input id="s-title" name="title" defaultValue={series?.title} required autoFocus />
      </Field>
      <Field label="Description" htmlFor="s-desc">
        <Textarea id="s-desc" name="description" defaultValue={series?.description ?? ""} rows={3} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start date" htmlFor="s-start">
          <Input id="s-start" name="start_date" type="date" defaultValue={series?.start_date ?? ""} />
        </Field>
        <Field label="End date" htmlFor="s-end">
          <Input id="s-end" name="end_date" type="date" defaultValue={series?.end_date ?? ""} />
        </Field>
      </div>
      <Field label="Cover image URL" htmlFor="s-cover" hint="Optional. Image uploads arrive with audio storage.">
        <Input id="s-cover" name="cover_image" type="url" defaultValue={series?.cover_image ?? ""} placeholder="https://…" />
      </Field>
      <div className="flex justify-end gap-2">
        {onDone ? <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button> : null}
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : series ? "Save changes" : "Create series"}</Button>
      </div>
    </form>
  );
}

export function NewSeriesPanel({ existingTitles }: { existingTitles: string[] }) {
  const [open, setOpen] = useState(false);
  if (!open) return <Button variant="primary" onClick={() => setOpen(true)}>New series</Button>;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setOpen(false)}>
      <div role="dialog" aria-label="New series" className="w-full max-w-md rounded-xl border border-line bg-surface p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-4 font-serif text-xl">New series</h2>
        <SeriesForm onDone={() => setOpen(false)} existingTitles={existingTitles} />
      </div>
    </div>
  );
}
