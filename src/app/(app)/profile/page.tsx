import Link from "next/link";
import type { Metadata } from "next";
import { BookOpen, ChevronRight, Mic, Settings, Zap } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadProgress } from "@/lib/progress/load";
import { earnedBadges } from "@/lib/progress/compute";
import { noteCards } from "@/lib/queries";
import { BadgeCoin } from "@/components/progress/badge-coin";
import { BackLink, rowClass } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { noteTitle } from "@/lib/types";

export const metadata: Metadata = { title: "Profile" };

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "Y") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export default async function ProfilePage() {
  const { supabase, user } = await requireUser();
  const [{ data: profile }, loaded, recent] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    loadProgress(supabase, user.id),
    noteCards(supabase, { limit: 5 }),
  ]);
  const name = profile?.full_name ?? "";
  const p = loaded?.progress;
  const earned = p ? earnedBadges(p.badges) : [];

  const since = user.created_at ? new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(new Date(user.created_at)) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-4 tracking-[-0.02em]">
      <div className="flex items-center justify-between gap-3">
        <BackLink href="/settings" />
        <Link href="/settings#account" aria-label="Edit profile in settings" className="grid size-11 place-items-center rounded-full bg-surface text-ink hover:bg-sunken">
          <Settings className="size-5" aria-hidden />
        </Link>
      </div>

      <section className="pt-4 pb-2">
        <span className="grid size-20 place-items-center rounded-full bg-inverse text-2xl font-semibold text-on-inverse" aria-hidden>
          {initials(name)}
        </span>
        <h1 className="mt-4 text-[28px] leading-tight font-bold">{name || "Your profile"}</h1>
        <p className="mt-2 flex items-center gap-2 text-[15px] text-ink-secondary">
          <BookOpen className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{since ? `Writing since ${since}` : user.email}</span>
        </p>
      </section>

      {p ? (
        <dl className="grid grid-cols-2 gap-3">
          <div className="flex flex-col rounded-[24px] bg-surface p-5">
            <dt className="text-sm text-ink-secondary">Writing streak</dt>
            <dd className="mt-3 flex items-center gap-2 text-[32px] leading-none font-bold tabular-nums">{p.streak.current} <Zap className="size-5 text-coral" aria-hidden /></dd>
            <dd className="mt-3 text-[13px] text-ink-faint">Best: {p.streak.longest}</dd>
          </div>
          <div className="flex flex-col rounded-[24px] bg-surface p-5">
            <dt className="text-sm text-ink-secondary">Days written</dt>
            <dd className="mt-3 text-[32px] leading-none font-bold tabular-nums">{p.totals.activeDays}</dd>
            <dd className="mt-3 text-[13px] text-ink-faint">{p.totals.notes} notes in all</dd>
          </div>
        </dl>
      ) : null}

      {p ? (
        <section aria-labelledby="pbadges-h" className="space-y-4 rounded-[24px] bg-surface p-5">
          <Link href="/progress/badges" className="flex items-center justify-between">
            <h2 id="pbadges-h" className="text-base font-semibold">Badges</h2>
            <span className="inline-flex items-center gap-1 text-[15px] font-medium">{earned.length} <ChevronRight className="size-4 text-ink-faint" aria-hidden /></span>
          </Link>
          {earned.length ? (
            <ul className="flex -space-x-2">
              {earned.slice(0, 6).map((b) => (
                <li key={b.id} className="rounded-full ring-2 ring-surface">
                  <Link href={`/progress/badges/${b.id}`} aria-label={b.name}><BadgeCoin group={b.group} size={44} /></Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-secondary">Your first badge comes with your first note.</p>
          )}
        </section>
      ) : null}

      <section aria-labelledby="activity-h" className="space-y-3 pt-2">
        <h2 id="activity-h" className="text-[11px] font-semibold text-ink-faint uppercase">Recent</h2>
        {recent.length || earned.length ? (
          <ul className="divide-y divide-hairline overflow-hidden rounded-[24px] bg-surface">
            {earned[0] ? (
              <li>
                <Link href={`/progress/badges/${earned[0].id}`} className={rowClass}>
                  <BadgeCoin group={earned[0].group} size={32} />
                  <span className="min-w-0 flex-1 text-[15px]">You earned the {earned[0].name} badge</span>
                  {earned[0].earnedOn ? <span className="text-[13px] text-ink-faint">{formatDate(earned[0].earnedOn, { day: "numeric", month: "short" })}</span> : null}
                </Link>
              </li>
            ) : null}
            {recent.map((n) => (
              <li key={n.id}>
                <Link href={`/notes/${n.id}`} className={rowClass}>
                  {n.note_type === "study" ? <BookOpen className="size-5 shrink-0" aria-hidden /> : <Mic className="size-5 shrink-0" aria-hidden />}
                  <span className="min-w-0 flex-1 truncate text-[15px]">You wrote {noteTitle(n)}</span>
                  <span className="text-[13px] text-ink-faint">{formatDate(n.updated_at.slice(0, 10), { day: "numeric", month: "short" })}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-[24px] bg-surface p-5 text-sm text-ink-secondary">Nothing yet. Your notes will show up here as you write.</p>
        )}
      </section>
    </div>
  );
}
