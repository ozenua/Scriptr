import { Flame, Medal } from "lucide-react";
import { cx } from "@/components/ui";
import { plural } from "@/lib/format";
import type { PersonProgress } from "@/lib/community/load";

export function ProgressLine({ p }: { p: PersonProgress | undefined }) {
  if (!p) return <span className="text-sm text-muted">No progress shared yet</span>;
  const s = p.progress.streak;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
      <span className={cx("inline-flex items-center gap-1", s.status === "done" ? "text-[var(--heat-3)]" : undefined)}>
        <Flame className="size-3.5" aria-hidden />
        <span className="tabular-nums">{s.current}</span>
        <span className="sr-only">day streak</span>
        <span aria-hidden className="text-muted">day{s.current === 1 ? "" : "s"}</span>
      </span>
      <span className="text-muted">{plural(p.progress.week.active, "day")} this week</span>
      <span className="inline-flex items-center gap-1 text-muted">
        <Medal className="size-3.5" aria-hidden /> {plural(p.badges, "badge")}
      </span>
    </span>
  );
}
