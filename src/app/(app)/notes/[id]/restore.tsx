"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { restoreNote } from "@/app/actions/notes";
import { Button } from "@/components/ui";

export function RestoreButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button variant="primary" disabled={pending} onClick={() => start(async () => { await restoreNote(id); router.refresh(); })}>
      {pending ? "Restoring…" : "Restore note"}
    </Button>
  );
}
