"use client";

import { useState } from "react";
import { PassagePopover } from "./passage-popover";
import { formatRef, parseRefKey } from "@/lib/scripture/parse";
import { cx } from "@/components/ui";

export function ScriptureChip({ refKey, meta, className }: { refKey: string; meta?: string; className?: string }) {
  const [anchor, setAnchor] = useState<DOMRect | null | undefined>(undefined);
  const r = parseRefKey(refKey);
  return (
    <>
      <button
        type="button"
        data-ref={refKey}
        onClick={(e) => setAnchor(anchor === undefined ? e.currentTarget.getBoundingClientRect() : undefined)}
        className={cx(
          "inline-flex items-center gap-1.5 rounded-md border border-scripture-line bg-scripture-bg px-2.5 py-1 text-sm text-scripture hover:bg-scripture-line",
          className,
        )}
      >
        {r ? formatRef(r) : refKey}
        {meta ? <span className="text-xs opacity-70">{meta}</span> : null}
      </button>
      {anchor !== undefined ? <PassagePopover refKey={refKey} anchor={anchor} onClose={() => setAnchor(undefined)} /> : null}
    </>
  );
}
