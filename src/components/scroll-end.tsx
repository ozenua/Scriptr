"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Horizontal scroller that starts at its right edge (the most recent weeks) when `active`. */
export function ScrollEnd({ active, className, children }: { active: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (active && ref.current) ref.current.scrollLeft = ref.current.scrollWidth;
  }, [active]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
