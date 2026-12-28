import { cx } from "@/components/ui";
import { initials } from "@/lib/community/names";

const TONES = ["bg-[var(--heat-1)] text-[var(--heat-4)]", "bg-accent-soft text-accent", "bg-surface-2 text-ink-2"];

export function Avatar({ name, id, size = 40 }: { name: string; id: string; size?: number }) {
  const tone = TONES[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % TONES.length];
  return (
    <span
      className={cx("inline-grid shrink-0 place-items-center rounded-full font-medium", tone)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}
