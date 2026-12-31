"use client";

import { useEffect, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

/** A white card of settings rows (mobile design: Settings as grouped lists). */
export function SettingsGroup({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-[24px] bg-surface">{children}</div>;
}

/** One settings row: icon, label, current value and chevron. Tapping it opens the controls in place. */
export function SettingsSection({
  id,
  title,
  icon,
  value,
  status,
  children,
}: {
  id?: string;
  title: string;
  icon: ReactNode;
  value?: ReactNode;
  status?: ReactNode;
  children: ReactNode;
}) {
  return (
    <details id={id} className="group/s scroll-mt-20 border-t border-hairline first:border-0">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3.5 hover:bg-sunken/60 [&::-webkit-details-marker]:hidden">
        <span className="text-ink [&>svg]:size-5" aria-hidden>{icon}</span>
        <span className="min-w-0 flex-1 truncate text-base font-medium">{title}</span>
        {status}
        {value ? <span className="shrink-0 text-sm text-ink-faint">{value}</span> : null}
        <ChevronRight className="size-4 shrink-0 text-ink-faint transition-transform group-open/s:rotate-90" aria-hidden />
      </summary>
      <div className="divide-y divide-hairline border-t border-hairline bg-page/40">{children}</div>
    </details>
  );
}

/** Opens the section named in the URL hash, e.g. /settings#progress. */
export function OpenSectionFromHash() {
  useEffect(() => {
    const open = () => {
      const el = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
      if (el instanceof HTMLDetailsElement) {
        el.open = true;
        el.scrollIntoView({ block: "start" });
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
