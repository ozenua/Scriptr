import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BookMarked, Layers, NotebookPen, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { activityForRange, localToday, noteCards } from "@/lib/queries";
import { NoteGrid } from "@/components/note-card";
import { NewNoteButton } from "@/components/shell/new-note";
import { ActivityGrid } from "@/components/activity-grid";
import { ScriptureChip } from "@/components/scripture/scripture-chip";
import { EmptyState } from "@/components/ui";
import { plural } from "@/lib/format";
import { noteTitle } from "@/lib/types";
import type { TopicSuggestions } from "@/lib/ai/schema";
import { loadProgress } from "@/lib/progress/load";
import { earnedBadges } from "@/lib/progress/compute";
import { ProgressSummary } from "@/components/progress/progress-ui";
import { NewBadges } from "@/components/progress/new-badges";

export const metadata: Metadata = { title: "Home" };

function greeting(tz: string) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: tz || "UTC" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default async function Home() {
  const { supabase, user } = await requireUser();
  const [{ data: profile }, { data: prefs }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("user_preferences").select("timezone").eq("user_id", user.id).maybeSingle(),
  ]);
  const tz = prefs?.timezone ?? "UTC";
  const today = localToday(tz);
  const from = new Date(today + "T00:00:00Z");
  from.setUTCDate(from.getUTCDate() - 7 * 20);
  const fromIso = from.toISOString().slice(0, 10);

  const [recent, seriesRes, scriptRes, activity, topicsRes, studyTopicsRes, aiRes, prog] = await Promise.all([
    noteCards(supabase, { limit: 6 }),
    supabase.from("series").select("id, title, description, last_accessed_at, updated_at, notes(count)").order("last_accessed_at", { ascending: false, nullsFirst: false }).order("updated_at", { ascending: false }).limit(3),
    supabase.from("scripture_library").select("ref_key, note_count, last_referenced").order("last_referenced", { ascending: false }).limit(10),
    activityForRange(supabase, fromIso, today),
    supabase.from("topics").select("name"),
    supabase.from("notes").select("study_topic").eq("note_type", "study").is("deleted_at", null).not("study_topic", "is", null).order("updated_at", { ascending: false }).limit(30),
    supabase.from("ai_insights").select("target_id, content").eq("scope", "note_topics").eq("status", "ready").order("finished_at", { ascending: false }).limit(12),
    loadProgress(supabase, user.id),
  ]);

  const firstName = (profile?.full_name ?? "").split(" ")[0];
  const known = new Set((topicsRes.data ?? []).map((t) => t.name.toLowerCase()));
  const suggestions = [
    ...new Set((studyTopicsRes.data ?? []).map((n) => n.study_topic?.trim()).filter((t): t is string => !!t && !known.has(t.toLowerCase()))),
  ].slice(0, 6);
  const total = [...activity.values()].reduce((s, d) => s + d.total, 0);

  // AI topic suggestions waiting on recent notes (accepted or dismissed on the note itself).
  const pending = (aiRes.data ?? []).flatMap((r) =>
    ((r.content as TopicSuggestions | null)?.topics ?? []).map((t) => ({ noteId: r.target_id as string, name: t.name, reason: t.reason })),
  );
  const pendingNotes = pending.length
    ? (await supabase.from("notes").select("id, title, note_type").in("id", [...new Set(pending.map((p) => p.noteId))]).is("deleted_at", null)).data ?? []
    : [];
  const noteName = new Map(pendingNotes.map((n) => [n.id, noteTitle(n)]));
  const aiSuggestions = pending.filter((p) => noteName.has(p.noteId)).slice(0, 8);

  if (!recent.length) {
    return (
      <div>
        <h1 className="font-serif text-3xl tracking-tight">{greeting(tz)}{firstName ? `, ${firstName}` : ""}</h1>
        <div className="mt-10">
          <EmptyState icon={<NotebookPen className="size-5" />} title="Write your first note" action={<div className="w-48"><NewNoteButton /></div>}>
            <p>
              Choose <strong>Sermon note</strong> for a message you heard, or <strong>Bible study</strong> for your own study. As you
              type, references like <span className="scripture-ref">John 3:16</span> are linked to the passage.
            </p>
          </EmptyState>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-12">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl tracking-tight">{greeting(tz)}{firstName ? `, ${firstName}` : ""}</h1>
          <p className="mt-1 text-muted">Pick up where you left off, or start something new.</p>
        </div>
        <div className="w-44 max-md:hidden"><NewNoteButton /></div>
      </section>

      {prog ? (
        <section aria-label="Your progress" className="space-y-3">
          <NewBadges badges={prog.fresh} showLink />
          <ProgressSummary p={prog.progress} goal={prog.prefs.weeklyGoal} earned={earnedBadges(prog.progress.badges).length} />
        </section>
      ) : null}

      <section aria-labelledby="recent">
        <SectionHead id="recent" title="Recent notes" href="/notes" />
        <NoteGrid notes={recent} />
      </section>

      <div className="grid gap-12 lg:grid-cols-2">
        <section aria-labelledby="series-h">
          <SectionHead id="series-h" title="Series" href="/series" />
          {seriesRes.data?.length ? (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {seriesRes.data.map((s) => (
                <li key={s.id}>
                  <Link href={`/series/${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2/50">
                    <Layers className="size-4 shrink-0 text-accent" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium">{s.title}</span>
                    <span className="text-sm text-muted">{plural((s.notes as unknown as { count: number }[])?.[0]?.count ?? 0, "sermon")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Group related sermons into a series from any sermon note, or <Link className="text-accent hover:underline" href="/series">create one</Link>.</p>
          )}
        </section>

        <section aria-labelledby="scr-h">
          <SectionHead id="scr-h" title="Recent scriptures" href="/scriptures" />
          {scriptRes.data?.length ? (
            <div className="flex flex-wrap gap-2">
              {scriptRes.data.map((s) => (
                <ScriptureChip key={s.ref_key} refKey={s.ref_key} meta={s.note_count > 1 ? `×${s.note_count}` : undefined} />
              ))}
            </div>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted"><BookMarked className="size-4" /> Scriptures you reference will collect here.</p>
          )}
        </section>
      </div>

      <section aria-labelledby="act-h">
        <SectionHead id="act-h" title="Study activity" href="/timeline" meta={`${plural(total, "activity", "activities")} in the last 20 weeks`} />
        <div className="rounded-xl border border-line bg-surface p-4">
          <ActivityGrid from={fromIso} to={today} days={activity} hrefFor={(d) => `/timeline?year=${d.slice(0, 4)}&day=${d}`} />
        </div>
      </section>

      {suggestions.length || aiSuggestions.length ? (
        <section aria-labelledby="sug-h">
          <SectionHead id="sug-h" title="Suggested topics" meta={aiSuggestions.length ? "Waiting on your recent notes" : "From your study themes"} />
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
            {suggestions.map((s) => (
              <Link key={s} href={`/topics?new=${encodeURIComponent(s)}`} className="rounded-full border border-dashed border-line-strong px-3 py-1 text-sm text-ink-2 hover:border-accent hover:text-accent">
                + {s}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function SectionHead({ id, title, href, meta }: { id: string; title: string; href?: string; meta?: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 id={id} className="font-serif text-xl">{title}</h2>
      {meta ? <span className="mr-auto ml-3 text-sm text-muted">{meta}</span> : null}
      {href ? (
        <Link href={href} className="inline-flex items-center gap-1 text-sm text-accent hover:underline">
          View all <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}
