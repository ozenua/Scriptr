"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";
import { createGroup, joinGroup } from "@/app/actions/community";

export function CreateGroupForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const r = await createGroup(String(f.get("name") ?? ""), String(f.get("description") ?? ""));
          if ("error" in r) return setError(r.error);
          router.push(`/community/groups/${r.data}`);
        });
      }}
    >
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label="Group name" htmlFor="group-name">
        <Input id="group-name" name="name" maxLength={80} placeholder="e.g. Tuesday Bible study" required />
      </Field>
      <Field label="What's it for?" htmlFor="group-desc" hint="Optional. Members see this.">
        <Textarea id="group-desc" name="description" rows={2} maxLength={500} />
      </Field>
      <Button type="submit" variant="primary" disabled={busy}>{busy ? "Creating…" : "Create group"}</Button>
    </form>
  );
}

export function JoinGroupForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        const raw = String(new FormData(e.currentTarget).get("code") ?? "").trim();
        // Accept a pasted link as well as a bare code.
        const code = raw.split("/").filter(Boolean).pop() ?? "";
        if (!code) return;
        start(async () => {
          const r = await joinGroup(code);
          if ("error" in r) return setError(r.error);
          router.push(`/community/groups/${r.data}`);
        });
      }}
    >
      <label htmlFor="join-code" className="text-sm font-medium text-ink-2">Have an invite? Paste the link or code</label>
      <div className="flex gap-2">
        <Input id="join-code" name="code" placeholder="Group code or link" autoComplete="off" />
        <Button type="submit" disabled={busy}>Join</Button>
      </div>
      {error ? <Alert tone="error">{error}</Alert> : null}
    </form>
  );
}
