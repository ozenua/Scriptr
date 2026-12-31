import { cx } from "@/components/ui";
import { initials } from "@/lib/community/names";

const TONES = ["bg-accent-soft text-accent", "bg-study-tint text-study", "bg-marker-blue-tint text-marker-blue", "bg-ok-tint text-ok"];

export function Avatar({ name, id, size = 40, ring = false }: { name: string; id: string; size?: number; ring?: boolean }) {
  const tone = TONES[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % TONES.length];
  return (
    <span
      className={cx("inline-grid shrink-0 place-items-center rounded-full font-semibold", tone, ring && "ring-2 ring-surface")}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

/** Overlapping avatars, in join order, with a "+n" chip when there are more. */
export function AvatarStack({ people, max = 4, size = 28 }: { people: { id: string; full_name: string }[]; max?: number; size?: number }) {
  const shown = people.slice(0, max);
  const more = people.length - shown.length;
  return (
    <span className="flex -space-x-2" aria-hidden>
      {shown.map((p) => (
        <Avatar key={p.id} name={p.full_name} id={p.id} size={size} ring />
      ))}
      {more > 0 ? (
        <span className="inline-grid place-items-center rounded-full bg-sunken text-[11px] font-semibold text-ink-secondary ring-2 ring-surface" style={{ width: size, height: size }}>
          +{more}
        </span>
      ) : null}
    </span>
  );
}
