import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Bell, BookOpen, ChevronRight, Layers, Mic, NotebookPen, Search, Sparkles, Star } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { localToday, noteCards, type NoteCardData } from "@/lib/queries";
import { NewNoteButton } from "@/components/shell/new-note";
import { EmptyState, cx } from "@/components/ui";
import { Avatar } from "@/components/community/avatar";
import { myNotifications } from "@/lib/community/encouragements";
import { BadgeCoin } from "@/components/progress/badge-coin";
import { NewBadges } from "@/components/progress/new-badges";
import { formatDate, plural } from "@/lib/format";
import { noteTitle } from "@/lib/types";
import type { TopicSuggestions } from "@/lib/ai/schema";
import { loadProgress } from "@/lib/progress/load";
import { earnedBadges, type Progress } from "@/lib/progress/compute";
import { formatRef, parseRefKey } from "@/lib/scripture/parse";

export const metadata: Metadata = { title: "Home" };

function greeting(tz: string) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: tz || "UTC" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const refLabel = (key: string) => {
  const r = parseRefKey(key);
  return r ? formatRef(r) : key;
};

/** HOME (mobile design): greeting, recent notes by day, a passage to return to, series, badges, scriptures, this week. */
export default async function Home() {
  const { supabase, user } = await requireUser();
  const [{ data: profile }, { data: prefs }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("user_preferences").select("timezone").eq("user_id", user.id).maybeSingle(),
  ]);
  const tz = prefs?.timezone ?? "UTC";
  const today = localToday(tz);

  const [recent, seriesRes, scriptRes, aiRes, prog, nudges] = await Promise.all([
    noteCards(supabase, { limit: 5, order: "newest" }),
    supabase.from("series").select("id, title, last_accessed_at, updated_at, notes(count)").order("last_accessed_at", { ascending: false, nullsFirst: false }).order("updated_at", { ascending: false }).limit(3),
    supabase.from("scripture_library").select("ref_key, note_count, last_referenced").order("last_referenced", { ascending: false }).limit(10),
    supabase.from("ai_insights").select("target_id, content").eq("scope", "note_topics").eq("status", "ready").order("finished_at", { ascending: false }).limit(12),
    loadProgress(supabase, user.id),
    myNotifications(supabase),
  ]);
  const unread = nudges.filter((n) => n.unread).length;
  const { data: summaries } = recent.length
    ? await supabase.from("ai_insights").select("target_id").eq("scope", "note_summary").eq("status", "ready").in("target_id", recent.map((n) => n.id))
    : { data: [] as { target_id: string }[] };
  const summarised = new Set((summaries ?? []).map((s) => s.target_id));

  const name = profile?.full_name ?? "";
  const firstName = name.split(" ")[0];
  const hello = `${greeting(tz)}${firstName ? `, ${firstName}` : ""}`;
  const dateLine = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: tz }).format(new Date());

  // AI tag suggestions waiting on recent study notes (accepted or dismissed on the note itself).
  const pending = (aiRes.data ?? []).flatMap((r) =>
    ((r.content as TopicSuggestions | null)?.topics ?? []).map((t) => ({ noteId: r.target_id as string, name: t.name, reason: t.reason })),
  );
  const pendingNotes = pending.length
    ? (await supabase.from("notes").select("id, title, note_type").in("id", [...new Set(pending.map((p) => p.noteId))]).eq("note_type", "study").is("deleted_at", null)).data ?? []
    : [];
  const noteName = new Map(pendingNotes.map((n) => [n.id, noteTitle(n)]));
  const aiSuggestions = pending.filter((p) => noteName.has(p.noteId)).slice(0, 8);

  const header = (
    <header className="flex h-[46px] items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={name || "You"} id={user.id} size={46} />
        <div className="min-w-0 leading-[1.4]">
          <h1 className="truncate text-[19px] font-bold">{hello}</h1>
          <p className="text-[13px] text-ink-faint">{dateLine}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
      <Link href="/notifications" aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} className="relative grid size-[46px] shrink-0 place-items-center rounded-full bg-surface text-ink hover:bg-sunken">
        <Bell className="size-[21px]" aria-hidden />
        {unread ? (
          <span className="absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-page bg-accent px-1 text-[10px] font-semibold text-white" aria-hidden>
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </Link>
      <Link href="/search" aria-label="Search notes" className="grid size-[46px] shrink-0 place-items-center rounded-full bg-surface text-ink hover:bg-sunken">
        <Search className="size-[21px]" aria-hidden />
      </Link>
      </div>
    </header>
  );

  if (!recent.length) {
    return (
      <div className="space-y-8 tracking-[-0.02em]">
        {header}
        <EmptyState icon={<NotebookPen className="size-5" />} title="Write your first note" action={<div className="w-48"><NewNoteButton /></div>}>
          <p>
            Choose <strong>Sermon note</strong> for a message you heard, or <strong>Bible study</strong> for your own study. As you
            type, references like <span className="scripture-ref">John 3:16</span> are linked to the passage.
          </p>
        </EmptyState>
      </div>
    );
  }

  const returnTo = scriptRes.data?.[0];
  const earned = prog ? earnedBadges(prog.progress.badges) : [];

  return (
    <div className="mx-auto max-w-2xl space-y-8 tracking-[-0.02em]">
      {header}
      {prog ? <NewBadges badges={prog.fresh} showLink /> : null}

      <div className="space-y-6">
        <div className="space-y-4">
          {groupByDay(recent, today).map((g) => (
            <section key={g.date} aria-label={g.label} className="space-y-3">
              <h2 className="text-xl leading-[1.4] font-semibold">{g.label}</h2>
              <ul className="overflow-hidden rounded-[24px] bg-surface">
                {g.notes.map((n) => (
                  <li key={n.id} className="border-t border-page first:border-0">
                    <HomeNote note={n} summary={summarised.has(n.id)} />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {returnTo ? (
            <Link href={`/scriptures/${encodeURIComponent(returnTo.ref_key)}`} className="group block space-y-2 rounded-[24px] bg-surface px-4 py-[15px] hover:bg-sunken/60">
              <p className="text-[11px] leading-[1.4] font-semibold text-ink-faint uppercase">Return to</p>
              <div className="flex items-center gap-2.5">
                <p className="min-w-0 flex-1 text-2xl leading-tight font-semibold">{refLabel(returnTo.ref_key)}</p>
                <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-accent-soft text-coral">
                  <ArrowRight className="size-[17px]" aria-hidden />
                </span>
              </div>
              <p className="pt-0.5 text-[13px] leading-[1.4] text-ink-faint">
                You have written on this {plural(returnTo.note_count, "time")}
                {returnTo.last_referenced ? ` · last on ${formatDate(returnTo.last_referenced, { day: "numeric", month: "long" })}` : ""}
              </p>
            </Link>
          ) : null}
        </div>

        <div className="flex justify-center">
          <Link href="/notes" className="inline-flex items-center gap-1 rounded-full bg-sunken-hover px-3 py-2 text-base leading-[1.1] font-medium text-ink hover:bg-hairline">
            See all notes <ChevronRight className="size-4" aria-hidden />
          </Link>
        </div>

        <hr className="border-hairline" />

        <section aria-labelledby="series-h" className="space-y-3">
          <SectionHead id="series-h" title="Recent Series" href="/notes?type=series" link="View series" />
          {seriesRes.data?.length ? (
            <ul className="rounded-[24px] bg-surface py-2.5">
              {seriesRes.data.map((s) => (
                <li key={s.id} className="border-t border-hairline first:border-0">
                  <Link href={`/series/${s.id}`} className="block space-y-1 px-5 py-2 hover:bg-sunken/60">
                    <span className="block truncate text-base leading-[1.4] font-medium">{s.title}</span>
                    <span className="flex items-center gap-2 text-sm text-ink-secondary">
                      <Layers className="size-4 text-coral" aria-hidden />
                      {plural((s.notes as unknown as { count: number }[])?.[0]?.count ?? 0, "note")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-secondary">Group related sermons into a series from any sermon note.</p>
          )}
        </section>

        {earned.length ? (
          <section aria-labelledby="badges-h" className="space-y-5 rounded-[24px] bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 id="badges-h" className="text-base leading-[1.4]">Badges</h2>
              <MoreLink href="/progress/badges">See all</MoreLink>
            </div>
            <ul className="-mx-5 flex overflow-x-auto px-5 [scrollbar-width:none]">
              {earned.slice(0, 8).map((b) => (
                <li key={b.id} className="w-[95px] shrink-0">
                  <Link href={`/progress/badges/${b.id}`} className="flex flex-col items-center gap-2 text-center">
                    <BadgeCoin group={b.group} size={59} />
                    <span className="text-sm leading-[1.4] font-semibold">{b.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {scriptRes.data?.length ? (
          <section aria-labelledby="scr-h" className="space-y-5 pb-4">
            <SectionHead id="scr-h" title="Recent Scriptures" href="/scriptures" link="View all" />
            <ul className="flex flex-wrap gap-1">
              {scriptRes.data.map((s) => (
                <li key={s.ref_key}>
                  <Link href={`/scriptures/${encodeURIComponent(s.ref_key)}`} className="block rounded-full bg-inverse px-2.5 py-1.5 text-xs leading-[1.4] text-on-inverse hover:opacity-85">
                    {refLabel(s.ref_key)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {prog ? <ThisWeek p={prog.progress} goal={prog.prefs.weeklyGoal} /> : null}

        {aiSuggestions.length ? (
          <section aria-labelledby="sug-h" className="space-y-3">
            <SectionHead id="sug-h" title="Suggested tags" />
            <div className="flex flex-wrap gap-2">
              {aiSuggestions.map((s) => (
                <Link
                  key={`${s.noteId}-${s.name}`}
                  href={`/notes/${s.noteId}`}
                  title={s.reason}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3 py-1 text-sm text-ink-2 hover:border-accent hover:text-accent"
                >
                  <Sparkles className="size-3.5 shrink-0 text-accent" aria-hidden />
                  <span className="shrink-0">{s.name}</span>
                  <span className="truncate text-xs text-muted">· {noteName.get(s.noteId)}</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function HomeNote({ note, summary }: { note: NoteCardData; summary: boolean }) {
  const sermon = note.note_type === "sermon";
  const Icon = sermon ? Mic : BookOpen;
  const meta = sermon ? note.minister_name || "Sermon" : note.primary_scripture ? refLabel(note.primary_scripture) : "Bible study";
  return (
    <Link href={`/notes/${note.id}`} className="flex flex-col gap-4 p-5 hover:bg-sunken/60">
      <span className="min-w-0 space-y-1">
        <span className="block truncate text-base leading-[1.4] font-semibold">{noteTitle(note)}</span>
        <span className="flex items-center gap-2 text-sm leading-[1.4] text-ink-faint">
          <Icon className={cx("size-4 shrink-0", sermon ? "text-coral" : "text-study")} aria-hidden />
          <span className="truncate">{meta}</span>
        </span>
      </span>
      {note.snippet ? <span className="truncate text-base leading-[1.4] text-ink-body">{note.snippet.replace(/\s+/g, " ")}</span> : null}
      {summary ? (
        <span className="inline-flex h-[26px] w-fit items-center gap-[5px] rounded-full bg-accent-soft pr-2.5 pl-2 text-xs font-medium text-accent">
          <Star className="size-[13px]" aria-hidden /> Summary
        </span>
      ) : null}
    </Link>
  );
}

const DAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];

function ThisWeek({ p, goal }: { p: Progress; goal: number }) {
  const { week, today } = p;
  const left = Math.max(0, goal - week.active);
  return (
    <section aria-labelledby="week-h" className="space-y-[9px] rounded-[24px] bg-surface px-4 py-[15px]">
      <div className="flex items-center justify-between leading-[1.4]">
        <h2 id="week-h" className="text-[17px] font-semibold">This week</h2>
        <Link href="/progress" className="text-[13px] text-ink-faint hover:text-ink">{week.active} of {goal} days</Link>
      </div>
      <ol className="flex justify-between" aria-label="Days this week">
        {week.days.map((d) => {
          const isToday = d.date === today;
          const state = d.active ? "studied" : d.future ? "still to come" : isToday ? "not yet today" : "rest day";
          const weekday = new Date(d.date + "T00:00:00Z").getUTCDay();
          return (
            <li key={d.date} className="flex flex-col items-center gap-2">
              <span className={cx("text-[11px] leading-[1.4] font-medium", isToday ? "text-ink" : "text-ink-faint")} aria-hidden>{DAY_LETTER[weekday]}</span>
              <span
                className={cx(
                  "size-5 rounded-full",
                  d.active ? "bg-coral" : isToday ? "border-2 border-dashed border-coral" : d.future ? "bg-hairline" : "bg-[var(--heat-1)]",
                )}
              />
              <span className="sr-only">{formatDate(d.date, { weekday: "long" })}: {state}</span>
            </li>
          );
        })}
      </ol>
      <p className="text-[13px] leading-[1.4] text-ink-faint">
        {week.goalMet ? "You reached your goal this week. That is a good week." : `${plural(left, "more day")} to reach your goal this week.`}
      </p>
    </section>
  );
}

function SectionHead({ id, title, href, link }: { id: string; title: string; href?: string; link?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-xl leading-[1.4] font-semibold">{title}</h2>
      {href ? <MoreLink href={href}>{link ?? "View all"}</MoreLink> : null}
    </div>
  );
}

function MoreLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm leading-[1.4] text-ink hover:underline">
      {children} <ChevronRight className="size-3.5" aria-hidden />
    </Link>
  );
}

/** "Today, Sunday", "Yesterday, Saturday", then "30th December 2026". */
function groupByDay(notes: NoteCardData[], today: string) {
  const y = new Date(today + "T00:00:00Z");
  y.setUTCDate(y.getUTCDate() - 1);
  const yesterday = y.toISOString().slice(0, 10);
  const weekday = (d: string) => formatDate(d, { weekday: "long" });
  const groups: { date: string; label: string; notes: NoteCardData[] }[] = [];
  for (const n of notes) {
    const d = n.note_date.slice(0, 10);
    let g = groups[groups.length - 1];
    if (!g || g.date !== d) {
      const day = Number(d.slice(8, 10));
      const label =
        d === today ? `Today, ${weekday(d)}` : d === yesterday ? `Yesterday, ${weekday(d)}` : `${day}${ordinal(day)} ${formatDate(d, { month: "long", year: "numeric" })}`;
      g = { date: d, label, notes: [] };
      groups.push(g);
    }
    g.notes.push(n);
  }
  return groups;
}

function ordinal(n: number) {
  if (n % 100 >= 11 && n % 100 <= 13) return "th";
  return ["th", "st", "nd", "rd"][n % 10] ?? "th";
}
