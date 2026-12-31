import { BADGE_GROUPS, type Badge } from "@/lib/progress/compute";
import { BadgeGrid } from "./badge-coin";

/** Every badge, grouped by kind (the "All badges" page). */
export function BadgeShelf({ badges }: { badges: Badge[] }) {
  return (
    <div className="space-y-9">
      {BADGE_GROUPS.map((g) => {
        const list = badges.filter((b) => b.group === g.id);
        const n = list.filter((b) => b.earnedOn).length;
        return (
          <section key={g.id} aria-labelledby={`bg-${g.id}`}>
            <div className="mb-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 id={`bg-${g.id}`} className="text-lg font-semibold">{g.label}</h3>
                <span className="text-sm text-muted tabular-nums">{n} of {list.length}</span>
              </div>
              <p className="text-sm text-muted">{g.blurb}</p>
            </div>
            <BadgeGrid badges={list} />
          </section>
        );
      })}
    </div>
  );
}
