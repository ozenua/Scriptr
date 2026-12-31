import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadProgress } from "@/lib/progress/load";
import { BADGE_DEFS } from "@/lib/progress/compute";
import { ladderFor, progressCaption, whatCounts } from "@/lib/progress/badge-info";
import { BadgeCoin, GROUP_STYLE } from "@/components/progress/badge-coin";
import { BackLink, cx } from "@/components/ui";
import { formatDate } from "@/lib/format";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: BADGE_DEFS.find((b) => b.id === id)?.name ?? "Badge" };
}

export default async function BadgeDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!BADGE_DEFS.some((b) => b.id === id)) notFound();
  const { supabase, user } = await requireUser();
  const loaded = await loadProgress(supabase, user.id);
  if (!loaded) notFound();
  const p = loaded.progress;
  const b = p.badges.find((x) => x.id === id)!;
  const style = GROUP_STYLE[b.group];
  const ladder = ladderFor(p.badges, id);
  const currentTier = ladder.find((x) => !x.earnedOn);
  const toGo = b.target - b.current;
  const pct = Math.round((b.current / b.target) * 100);

  return (
    <div className="content-reading">
      <div className="mb-6"><BackLink href="/progress/badges" label="Badges" /></div>

      <div className="lg:grid lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-10">
        <section className="flex flex-col items-center rounded-[28px] bg-surface px-6 py-8 text-center lg:self-start">
          <BadgeCoin group={b.group} locked={!b.earnedOn} size={104} />
          <span className="mt-4 rounded-full px-3 py-1 text-xs font-semibold" style={{ background: style.tint, color: style.ink }}>
            {style.label}
          </span>
          <h1 className="mt-3 text-[28px] leading-tight font-bold">{b.name}</h1>
          <p className="mt-1 text-ink-secondary">{b.description}.</p>
          {b.earnedOn ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ok-tint px-3 py-1 text-sm font-medium text-ok">
              <Check className="size-4" aria-hidden /> Earned {formatDate(b.earnedOn, { day: "numeric", month: "long", year: "numeric" })}
            </p>
          ) : null}

          <div className="mt-6 w-full text-left">
            <div
              className="h-2 overflow-hidden rounded-full bg-sunken"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={b.target}
              aria-valuenow={b.current}
              aria-label={`${b.current} of ${b.target}`}
            >
              <div className={cx("h-full rounded-full", b.earnedOn ? "bg-ok" : "bg-coral")} style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-2 flex justify-between gap-3 text-sm text-ink-secondary">
              <span>{progressCaption(b, p)}</span>
              <span className="tabular-nums">{b.earnedOn ? "Done" : `${toGo} to go`}</span>
            </div>
          </div>
        </section>

        <div className="mt-8 space-y-8 lg:mt-0">
          <section aria-labelledby="counts-h">
            <h2 id="counts-h" className="mb-3 text-[11px] font-semibold tracking-[0.06em] text-ink-secondary uppercase">What counts</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-xl bg-surface">
              {whatCounts(id).map((line) => (
                <li key={line} className="px-5 py-4 text-[15px] text-ink-body">{line}</li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="ladder-h">
            <h2 id="ladder-h" className="mb-3 text-[11px] font-semibold tracking-[0.06em] text-ink-secondary uppercase">
              {ladder.length > 1 ? "The rest of this ladder" : "This badge"}
            </h2>
            <ol className="divide-y divide-line overflow-hidden rounded-xl bg-surface">
              {ladder.map((t) => (
                <li key={t.id} className={cx(t.id === id && "bg-sunken")}>
                  <Link href={`/progress/badges/${t.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-sunken" aria-current={t.id === id ? "page" : undefined}>
                    <BadgeCoin group={t.group} locked={!t.earnedOn} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.name}</span>
                      <span className="block truncate text-sm text-ink-secondary">{t.description}</span>
                    </span>
                    {t.earnedOn ? (
                      <span className="grid size-7 place-items-center rounded-full bg-ok text-surface" aria-label="Earned">
                        <Check className="size-4" aria-hidden />
                      </span>
                    ) : t.id === currentTier?.id ? (
                      <span className="rounded-full bg-inverse px-2.5 py-1 text-xs font-semibold text-on-inverse tabular-nums">
                        {t.current} / {t.target}
                      </span>
                    ) : (
                      <span className="text-sm text-ink-faint">Locked</span>
                    )}
                  </Link>
                </li>
              ))}
            </ol>
          </section>

          <p className="text-sm text-ink-secondary">Badges are private until you join a group. Nobody is ranked by them.</p>
        </div>
      </div>
    </div>
  );
}
