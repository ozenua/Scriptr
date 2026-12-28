"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import type { Badge } from "@/lib/progress/compute";
import { markBadgesSeen } from "@/app/actions/progress";
import { BadgeMedal } from "./progress-ui";

/** Announces badges earned since the user last looked, once each. */
export function NewBadges({ badges, showLink = false }: { badges: Badge[]; showLink?: boolean }) {
  const [open, setOpen] = useState(badges.length > 0);
  const [, start] = useTransition();
  if (!open || !badges.length) return null;
  const dismiss = () => {
    setOpen(false);
    start(() => void markBadgesSeen(badges.map((b) => b.id)));
  };
  const shown = badges.slice(0, 4);
  return (
    <div role="status" className="relative flex flex-wrap items-center gap-4 rounded-xl border border-[var(--heat-2)]/60 bg-[var(--heat-1)]/25 p-4 pr-12">
      <div className="flex -space-x-3">
        {shown.map((b) => (
          <BadgeMedal key={b.id} badge={b} size={48} />
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {badges.length === 1 ? `New badge: ${badges[0].name}` : `You earned ${badges.length} new badges`}
        </p>
        <p className="text-sm text-ink-2">
          {badges.length === 1
            ? badges[0].description + "."
            : shown.map((b) => b.name).join(", ") + (badges.length > shown.length ? ` and ${badges.length - shown.length} more.` : ".")}
          {showLink ? (
            <>
              {" "}
              <Link href="/progress" onClick={dismiss} className="text-accent hover:underline">See your badges</Link>
            </>
          ) : null}
        </p>
      </div>
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="absolute top-3 right-3 grid size-8 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-ink">
        <X className="size-4" />
      </button>
    </div>
  );
}
