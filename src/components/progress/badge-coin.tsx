import Link from "next/link";
import { Activity, Flame, PenTool, Sun } from "lucide-react";
import { cx } from "@/components/ui";
import type { Badge, BadgeGroup } from "@/lib/progress/compute";

/** Coin colours per group (design PRD 3.5). Locked coins go grey but keep the glyph. */
export const GROUP_STYLE: Record<BadgeGroup, { tint: string; ink: string; glyph: typeof Flame; label: string }> = {
  "showing-up": { tint: "var(--coin-showing-up-tint)", ink: "var(--coin-showing-up-ink)", glyph: Flame, label: "Showing up" },
  consistency: { tint: "var(--coin-consistency-tint)", ink: "var(--coin-consistency-ink)", glyph: Activity, label: "Consistency" },
  writing: { tint: "var(--coin-writing-tint)", ink: "var(--coin-writing-ink)", glyph: PenTool, label: "Writing" },
  scripture: { tint: "var(--coin-scripture-tint)", ink: "var(--coin-scripture-ink)", glyph: Sun, label: "Scripture" },
};
const LOCKED = { tint: "var(--coin-locked-tint)", ink: "var(--coin-locked-ink)" };

/**
 * The badge coin: group tint with a 2.2 stroke in the group ink, an inner hairline
 * ring at 45%, two "open book" curves across the lower half, and the group glyph above.
 */
export function BadgeCoin({ group, locked, size = 58 }: { group: BadgeGroup; locked?: boolean; size?: number }) {
  const g = GROUP_STYLE[group];
  const { tint, ink } = locked ? LOCKED : g;
  const Glyph = g.glyph;
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 58 58" width={size} height={size} className="absolute inset-0">
        <circle cx="29" cy="29" r="27.4" fill={tint} stroke={ink} strokeWidth="2.2" />
        <circle cx="29" cy="29" r="22" fill="none" stroke={ink} strokeOpacity="0.45" strokeWidth="1" />
        <path d="M15 37.5c4.6-2.6 9.4-2.6 14 0 4.6-2.6 9.4-2.6 14 0" fill="none" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
        <path d="M17 42c4-2 8-2 12 0 4-2 8-2 12 0" fill="none" stroke={ink} strokeOpacity="0.7" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
      <Glyph className="relative" style={{ color: ink, width: size * 0.34, height: size * 0.34, marginTop: -size * 0.2 }} strokeWidth={2.2} />
    </span>
  );
}

/** Kept for older call sites: a coin for a badge. */
export function BadgeMedal({ badge, size = 56 }: { badge: Badge; size?: number }) {
  return <BadgeCoin group={badge.group} locked={!badge.earnedOn} size={size} />;
}

const pct = (b: Badge) => Math.round((b.current / b.target) * 100);

/**
 * The shield card (design PRD 3.5): white when earned, grey when locked, a 58px coin,
 * a count pill at its foot, the label beneath and, while locked, a progress bar.
 */
export function BadgeShield({ badge, href }: { badge: Badge; href?: string }) {
  const earned = !!badge.earnedOn;
  const body = (
    <>
      <span
        className={cx(
          "relative flex h-[122px] w-full max-w-[109px] flex-col items-center justify-center rounded-[22px] pb-3",
          earned ? "bg-surface ring-1 ring-hairline ring-inset" : "bg-[var(--shield-locked)]",
        )}
      >
        <BadgeCoin group={badge.group} locked={!earned} />
        <span
          className={cx(
            "absolute bottom-2.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
            earned ? "bg-inverse text-on-inverse" : "bg-surface text-ink-secondary ring-1 ring-hairline",
          )}
        >
          {earned ? badge.target : `${badge.current}/${badge.target}`}
        </span>
      </span>
      <span className={cx("mt-2 line-clamp-2 text-center text-[13px] leading-tight font-medium", !earned && "text-ink-secondary")}>{badge.name}</span>
      {!earned ? (
        <span className="mt-1.5 h-1 w-16 overflow-hidden rounded-full bg-sunken" aria-hidden>
          <span className="block h-full rounded-full bg-coral" style={{ width: `${pct(badge)}%` }} />
        </span>
      ) : null}
      <span className="sr-only">{earned ? "Earned" : `${badge.current} of ${badge.target}`}</span>
    </>
  );
  return href ? (
    <Link href={href} className="group flex flex-col items-center rounded-[22px] focus-visible:outline-offset-4">
      {body}
    </Link>
  ) : (
    <div className="flex flex-col items-center">{body}</div>
  );
}

/** Shield grid: 3-up on phones, 4-up from 640, 6-up from 1024. */
export function BadgeGrid({ badges, linked = true, compact = false }: { badges: Badge[]; linked?: boolean; compact?: boolean }) {
  return (
    <ul className={cx("grid grid-cols-3 gap-x-3 gap-y-5", !compact && "sm:grid-cols-4 lg:grid-cols-6")}>
      {badges.map((b) => (
        <li key={b.id}>
          <BadgeShield badge={b} href={linked ? `/progress/badges/${b.id}` : undefined} />
        </li>
      ))}
    </ul>
  );
}
