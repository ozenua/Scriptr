"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createTopic } from "@/app/actions/topics";
import { Button, Input } from "@/components/ui";

export function NewTopicForm({ initial }: { initial: string }) {
  const [name, setName] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="flex max-w-md gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        start(async () => {
          const t = await createTopic(name);
          router.push(`/topics/${t.id}`);
        });
      }}
    >
      <label htmlFor="new-topic" className="sr-only">New topic name</label>
      <Input id="new-topic" value={name} onChange={(e) => setName(e.target.value)} placeholder="New topic, e.g. Grace" autoFocus={!!initial} />
      <Button type="submit" variant="primary" disabled={pending || !name.trim()}>Create</Button>
    </form>
  );
}
