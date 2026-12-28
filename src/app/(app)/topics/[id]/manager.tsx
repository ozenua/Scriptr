"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteTopic, mergeTopics, updateTopic } from "@/app/actions/topics";
import { ConfirmDialog } from "@/components/confirm";
import { Alert, Button, Field, Input, Textarea, cx, inputClass } from "@/components/ui";

export function TopicManager({ topic, others }: { topic: { id: string; name: string; description: string | null }; others: { id: string; name: string }[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "edit" | "merge" | "delete">("idle");
  const [error, setError] = useState<string | null>(null);
  const [clash, setClash] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  const [pending, start] = useTransition();
  const targetName = others.find((o) => o.id === target)?.name;

  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" onClick={() => setMode("edit")}>Rename / describe</Button>
        {others.length ? <Button size="sm" variant="ghost" onClick={() => setMode("merge")}>Merge into…</Button> : null}
        <Button size="sm" variant="ghost" className="text-danger" onClick={() => setMode("delete")}>Delete</Button>
      </div>

      {mode === "edit" ? (
        <form
          className="mt-4 max-w-md space-y-3 rounded-xl border border-line bg-surface p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            start(async () => {
              const r = await updateTopic(topic.id, { name: String(f.get("name")), description: String(f.get("description")) });
              if ("error" in r && r.error) {
                setError(r.error);
                setClash("clashId" in r ? (r.clashId ?? null) : null);
              } else {
                setMode("idle");
                router.refresh();
              }
            });
          }}
        >
          {error ? (
            <Alert tone="error">
              {error}{" "}
              {clash ? <button type="button" className="underline" onClick={() => { setTarget(clash); setMode("merge"); setError(null); }}>Merge now</button> : null}
            </Alert>
          ) : null}
          <Field label="Name" htmlFor="t-name"><Input id="t-name" name="name" defaultValue={topic.name} required /></Field>
          <Field label="Description" htmlFor="t-desc"><Textarea id="t-desc" name="description" defaultValue={topic.description ?? ""} rows={3} /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setMode("idle")}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Save</Button>
          </div>
        </form>
      ) : null}

      {mode === "merge" ? (
        <div className="mt-4 max-w-md space-y-3 rounded-xl border border-line bg-surface p-4">
          <p className="text-sm text-ink-2">Move every note tagged <strong>{topic.name}</strong> to another topic, then remove <strong>{topic.name}</strong>. No notes are deleted.</p>
          <label htmlFor="merge-target" className="sr-only">Merge into</label>
          <select id="merge-target" value={target} onChange={(e) => setTarget(e.target.value)} className={cx(inputClass, "h-9")}>
            <option value="">Choose a topic…</option>
            {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMode("idle")}>Cancel</Button>
            <Button variant="primary" disabled={!target || pending} onClick={() => start(() => mergeTopics(topic.id, target))}>
              {targetName ? `Merge into ${targetName}` : "Merge"}
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={mode === "delete"}
        title={`Delete topic “${topic.name}”?`}
        body="The topic is removed from your notes. The notes themselves are kept."
        confirmLabel="Delete topic"
        busy={pending}
        onCancel={() => setMode("idle")}
        onConfirm={() => start(() => deleteTopic(topic.id))}
      />
    </div>
  );
}
