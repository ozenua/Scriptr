import { Flame } from "lucide-react";
import { cx } from "@/components/ui";
import { plural } from "@/lib/format";
import type { PersonProgress } from "@/lib/community/load";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];
const DOW_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dow = (d: string) => new Date(d + "T00:00:00Z").getUTCDay();

/** Seven dots: which days this week someone wrote. That's all a friend can see. */
export function WeekDots({ p, size = "sm" }: { p: PersonProgress | undefined; size?: "sm" | "md" }) {
  if (!p) return null;
  const days = p.progress.week.days;
  return (
    <ol className="flex gap-1" aria-label={`Wrote on ${p.progress.week.active} of 7 days this week`}>
      {days.map((d) => (
        <li
          key={d.date}
          title={`${DOW_LONG[dow(d.date)]}${d.active ? ": wrote" : ""}`}
          className={cx(
            "grid place-items-center rounded-full font-semibold",
            size === "sm" ? "size-5 text-[9px]" : "size-7 text-[11px]",
            d.active ? "bg-coral text-on-coral" : d.future ? "border border-dashed border-field-line text-ink-faint" : "bg-sunken text-ink-secondary",
          )}
        >
          <span aria-hidden>{DOW[dow(d.date)]}</span>
        </li>
      ))}
    </ol>
  );
}

export function StreakText({ p }: { p: PersonProgress | undefined }) {
  if (!p) return <span className="text-sm text-ink-secondary">No progress shared yet</span>;
  const s = p.progress.streak;
  return (
    <span className="inline-flex items-center gap-1 text-sm text-ink-secondary">
      <Flame className={cx("size-3.5", s.status === "done" && "text-accent")} aria-hidden />
      {s.current ? `${plural(s.current, "day")} in a row` : "No streak right now"}
      {s.status === "done" ? <span className="text-ink-faint"> · wrote today</span> : null}
    </span>
  );
}

/** A plain progress bar; coral while going, green once complete. */
export function Bar({ value, max, done, label, className, onSunken = false }: { value: number; max: number; done?: boolean; label: string; className?: string; onSunken?: boolean }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      aria-label={label}
      className={cx("relative block h-2 overflow-hidden rounded-full", onSunken ? "bg-surface" : "bg-sunken", className)}
    >
      <span className={cx("absolute inset-y-0 left-0 rounded-full", done ? "bg-ok" : "bg-coral")} style={{ width: `${pct}%` }} />
    </span>
  );
}
