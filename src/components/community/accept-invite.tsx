"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button } from "@/components/ui";
import { addFriendByCode, joinGroup } from "@/app/actions/community";

export function AcceptInvite({ kind, code, label }: { kind: "friend" | "group"; code: string; label: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <div className="space-y-3">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Button
        variant="primary"
        className="w-full"
        disabled={busy}
        onClick={() =>
          start(async () => {
            const r = kind === "friend" ? await addFriendByCode(code) : await joinGroup(code);
            if ("error" in r) return setError(r.error);
            router.push(kind === "friend" ? "/community" : `/community/groups/${r.data}`);
            router.refresh();
          })
        }
      >
        {busy ? "One moment…" : label}
      </Button>
    </div>
  );
}
