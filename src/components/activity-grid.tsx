import Link from "next/link";
import type { DayActivity } from "@/lib/queries";
import { cx } from "@/components/ui";
import { ScrollEnd } from "@/components/scroll-end";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HEAT = ["bg-[var(--heat-0)]", "bg-[var(--heat-1)]", "bg-[var(--heat-2)]", "bg-[var(--heat-3)]", "bg-[var(--heat-4)]"];

const iso = (d: Date) => d.toISOString().slice(0, 10);
const level = (n: number) => (n === 0 ? 0 : n === 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 3 : 4);

export type ActivityFilter = "all" | "sermon" | "study";

/**
 * Calendar heat map. It shows that study happened, not how "good" it was.
 * Streaks, weekly goals and badges live on the Progress page.
 */
export function ActivityGrid({
  from,
  to,
  days,
  filter = "all",
  hrefFor,
  selected,
  cell = 12,
}: {
  from: string; // inclusive, any weekday
  to: string; // inclusive
  days: Map<string, DayActivity>;
  filter?: ActivityFilter;
  hrefFor: (date: string) => string;
  selected?: string | null;
  cell?: number;
}) {
  const start = new Date(from + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - start.getUTCDay()); // back to Sunday
  const end = new Date(to + "T00:00:00Z");
  const weeks: Date[][] = [];
  for (let d = new Date(start); d <= end; ) {
    const w: Date[] = [];
    for (let i = 0; i < 7; i++) {
      w.push(new Date(d));
      d.setUTCDate(d.getUTCDate() + 1);
    }
    weeks.push(w);
  }
  const count = (a?: DayActivity) => (!a ? 0 : filter === "all" ? a.total : a[filter]);
  const gap = 3;

  return (
    <ScrollEnd active={iso(new Date()) <= to} className="overflow-x-auto pb-1">
      <div className="inline-flex flex-col gap-1">
        <div className="flex pl-7 text-[10px] text-muted" style={{ gap }} aria-hidden>
          {weeks.map((w, i) => {
            const first = w.find((d) => d.getUTCDate() === 1 && iso(d) >= from && iso(d) <= to);
            return (
              <span key={i} style={{ width: cell }} className="overflow-visible whitespace-nowrap">
                {first ? MONTHS[first.getUTCMonth()] : ""}
              </span>
            );
          })}
        </div>
        <div className="flex" style={{ gap }}>
          <div className="mr-1 flex w-6 flex-col text-[10px] text-muted" style={{ gap }} aria-hidden>
            {["", "Mon", "", "Wed", "", "Fri", ""].map((l, i) => (
              <span key={i} style={{ height: cell, lineHeight: `${cell}px` }}>{l}</span>
            ))}
          </div>
          {weeks.map((w, i) => (
            <div key={i} className="flex flex-col" style={{ gap }}>
              {w.map((d) => {
                const key = iso(d);
                const out = key < from || key > to;
                const a = days.get(key);
                const n = count(a);
                const label = describe(key, a, n, filter);
                const cls = cx(
                  "block rounded-[3px]",
                  out ? "opacity-0" : HEAT[level(n)],
                  selected === key && "ring-2 ring-accent ring-offset-1 ring-offset-bg",
                );
                const style = { width: cell, height: cell };
                return n > 0 && !out ? (
                  <Link key={key} href={hrefFor(key)} className={cls} style={style} title={label} aria-label={label} scroll={false} />
                ) : (
                  <span key={key} className={cls} style={style} title={out ? undefined : label} aria-hidden />
                );
              })}
            </div>
          ))}
        </div>
        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-muted" aria-hidden>
          Less
          {HEAT.map((h) => (
            <span key={h} className={cx("rounded-[3px]", h)} style={{ width: cell - 2, height: cell - 2 }} />
          ))}
          More
        </div>
      </div>
    </ScrollEnd>
  );
}

function describe(date: string, a: DayActivity | undefined, n: number, filter: ActivityFilter) {
  const d = new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  if (!a || n === 0) return `${d}: no activity`;
  const parts: string[] = [];
  if (filter !== "study" && a.sermon) parts.push(`${a.sermon} sermon`);
  if (filter !== "sermon" && a.study) parts.push(`${a.study} study`);
  return `${d}: ${n} ${n === 1 ? "activity" : "activities"} (${parts.join(", ")})`;
}
