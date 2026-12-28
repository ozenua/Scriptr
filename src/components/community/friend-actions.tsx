"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm";
import { removeFriend, respondFriend } from "@/app/actions/community";

export function RespondButtons({ id, name }: { id: string; name: string }) {
  const [busy, start] = useTransition();
  const router = useRouter();
  const go = (accept: boolean) =>
    start(async () => {
      await respondFriend(id, accept);
      router.refresh();
    });
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="primary" disabled={busy} onClick={() => go(true)} aria-label={`Accept ${name}`}>Accept</Button>
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => go(false)} aria-label={`Decline ${name}`}>Decline</Button>
    </div>
  );
}

export function RemoveFriendButton({ id, name, pending = false }: { id: string; name: string; pending?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => (pending ? start(async () => { await removeFriend(id); router.refresh(); }) : setOpen(true))} disabled={busy}>
        {pending ? "Cancel request" : "Remove"}
      </Button>
      <ConfirmDialog
        open={open}
        title={`Remove ${name} as a friend?`}
        body="You'll stop seeing each other's progress. You can add each other again later. Groups you share aren't affected."
        confirmLabel="Remove friend"
        tone="danger"
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            await removeFriend(id);
            setOpen(false);
            router.refresh();
          })
        }
      />
    </>
  );
}
