import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronLeft, Trophy } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadGroup } from "@/lib/community/load";
import { localToday } from "@/lib/queries";
import { challengeStatus, describeChallenge, rankStandings, scoreChallenge, type Challenge } from "@/lib/community/challenges";
import { formatDate, plural } from "@/lib/format";
import { cx } from "@/components/ui";
import { NOTE_TYPE_LABEL, noteTitle } from "@/lib/types";
import { Avatar } from "@/components/community/avatar";
import { CopyLink } from "@/components/community/copy-link";
import { ProgressLine } from "@/components/community/progress-line";
import { ChallengeForm, DeleteChallengeButton, GroupSettings, LeaveGroupButton, MemberControls, NewInviteLink, UnshareButton } from "@/components/community/group-controls";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("groups").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Group" };
}

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user } = await requireUser();
  const g = await loadGroup(supabase, id);
  if (!g) notFound();
  const { data: prefs } = await supabase.from("user_preferences").select("timezone").eq("user_id", user.id).maybeSingle();
  const today = localToday(prefs?.timezone ?? "UTC");
  const me = g.members.find((m) => m.user_id === user.id);
  const role = me?.role ?? "member";
  const isAdmin = role === "owner" || role === "admin";
  const nameOf = new Map(g.members.map((m) => [m.user_id, m.full_name || "Member"]));

  const current = g.challenges.filter((c) => challengeStatus(c, today) !== "finished");
  const finished = g.challenges.filter((c) => challengeStatus(c, today) === "finished");

  return (
    <div className="space-y-10">
      <div>
        <Link href="/community" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <ChevronLeft className="size-4" /> Community
        </Link>
        <h1 className="mt-2 font-serif text-3xl tracking-tight">{g.group.name}</h1>
        {g.group.description ? <p className="mt-1 max-w-2xl text-ink-2">{g.group.description}</p> : null}
        <p className="mt-1 text-sm text-muted">{plural(g.members.length, "member")}</p>
      </div>

      <section aria-labelledby="invite-h" className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 id="invite-h" className="font-medium">Invite people</h2>
          {isAdmin ? <NewInviteLink groupId={id} /> : null}
        </div>
        <CopyLink path={`/community/join/${g.group.invite_code}`} label="Group invite link" shareText={`Join “${g.group.name}” on Scriptr.`} />
        <p className="mt-2 text-xs text-muted">Anyone with this link can join. Code: <span className="font-mono tracking-wider text-ink-2">{g.group.invite_code}</span></p>
      </section>

      <section aria-labelledby="ch-h">
        <h2 id="ch-h" className="mb-3 font-serif text-xl">Challenges</h2>
        {current.length ? (
          <div className="space-y-4">
            {current.map((c) => (
              <ChallengeCard key={c.id} c={c} today={today} g={g} nameOf={nameOf} me={user.id} canRemove={role === "owner" || c.created_by === user.id} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">{isAdmin ? "No challenges running. Start one below." : "No challenges running right now."}</p>
        )}
        {isAdmin ? (
          <details className="mt-4 rounded-xl border border-line bg-surface p-4" open={!g.challenges.length}>
            <summary className="cursor-pointer font-medium">Start a challenge</summary>
            <div className="mt-4"><ChallengeForm groupId={id} today={today} /></div>
          </details>
        ) : null}
        {finished.length ? (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-ink-2">Finished challenges ({finished.length})</summary>
            <div className="mt-3 space-y-4">
              {finished.map((c) => (
                <ChallengeCard key={c.id} c={c} today={today} g={g} nameOf={nameOf} me={user.id} canRemove={role === "owner" || c.created_by === user.id} />
              ))}
            </div>
          </details>
        ) : null}
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="mem-h">
          <h2 id="mem-h" className="mb-3 font-serif text-xl">Members</h2>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {g.members.map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Avatar name={m.full_name} id={m.user_id} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {m.full_name || "Member"}
                    {m.user_id === user.id ? <span className="text-muted"> (you)</span> : null}
                    {m.role !== "member" ? <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-xs text-ink-2">{m.role === "owner" ? "Owner" : "Admin"}</span> : null}
                  </p>
                  <ProgressLine p={g.progress.get(m.user_id)} />
                </div>
                {m.user_id !== user.id ? (
                  <MemberControls groupId={id} userId={m.user_id} name={m.full_name} role={m.role} canManage={isAdmin} canSetRoles={role === "owner"} />
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="notes-h">
          <h2 id="notes-h" className="mb-1 font-serif text-xl">Shared notes</h2>
          <p className="mb-3 text-sm text-muted">To share one of yours, open the note and choose <strong>Share with a group</strong> from its menu.</p>
          {g.notes.length ? (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {g.notes.map((n) => (
                <li key={n.note_id} className="flex items-start gap-3 px-4 py-3">
                  <Link href={`/community/groups/${id}/notes/${n.note_id}`} className="min-w-0 flex-1 hover:underline">
                    <span className="block truncate font-medium">{noteTitle(n)}</span>
                    <span className="block text-xs text-muted">
                      {NOTE_TYPE_LABEL[n.note_type]} · {n.author_name} · {formatDate(n.note_date)}
                    </span>
                    {n.excerpt ? <span className="mt-1 line-clamp-2 block text-sm text-ink-2">{n.excerpt}</span> : null}
                  </Link>
                  {n.author_id === user.id || role === "owner" ? <UnshareButton groupId={id} noteId={n.note_id} mine={n.author_id === user.id} /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-line-strong p-6 text-sm text-muted">Nothing shared yet.</p>
          )}
        </section>
      </div>

      <section aria-labelledby="set-h" className="max-w-xl">
        <h2 id="set-h" className="mb-3 font-serif text-xl">{isAdmin ? "Group settings" : "Membership"}</h2>
        {isAdmin ? <GroupSettings groupId={id} name={g.group.name} description={g.group.description} isOwner={role === "owner"} /> : <LeaveGroupButton groupId={id} />}
      </section>
    </div>
  );
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadGroup>>>;

function ChallengeCard({ c, today, g, nameOf, me, canRemove }: { c: Challenge; today: string; g: Loaded; nameOf: Map<string, string>; me: string; canRemove: boolean }) {
  const status = challengeStatus(c, today);
  const standings = rankStandings(g.members.map((m) => scoreChallenge(c, m.user_id, g.progress.get(m.user_id)?.days ?? [], today)));
  const finishedCount = standings.filter((s) => s.complete).length;
  const unit = c.kind === "weekly_days" ? "weeks" : c.kind === "active_days" ? "days" : "notes";
  return (
    <article className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">{c.title}</h3>
          <p className="text-sm text-muted">
            {describeChallenge(c)} · {formatDate(c.start_date, { day: "numeric", month: "short" })} – {formatDate(c.end_date)}
            {status === "upcoming" ? " · Starts soon" : status === "finished" ? " · Finished" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-sm text-ink-2"><Trophy className="size-4 text-[var(--heat-3)]" aria-hidden /> {finishedCount} of {standings.length} done</span>
          {canRemove ? <DeleteChallengeButton groupId={c.group_id} challengeId={c.id} title={c.title} /> : null}
        </div>
      </div>
      <ol className="mt-4 space-y-2.5">
        {standings.map((s) => (
          <li key={s.userId} className="flex items-center gap-3">
            <span className={cx("w-32 shrink-0 truncate text-sm sm:w-40", s.userId === me && "font-medium")}>{nameOf.get(s.userId)}{s.userId === me ? " (you)" : ""}</span>
            <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
              <span className={cx("absolute inset-y-0 left-0 rounded-full", s.complete ? "bg-[var(--heat-3)]" : "bg-[var(--heat-2)]")} style={{ width: `${Math.round((s.done / s.needed) * 100)}%` }} />
            </span>
            <span className="w-28 shrink-0 text-right text-xs tabular-nums text-ink-2">
              {s.complete ? "Done" : `${s.done} of ${s.needed} ${unit}`}
              {c.kind === "weekly_days" && s.thisWeek !== undefined && !s.complete ? <span className="block text-muted">{s.thisWeek}/{c.target} this week</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </article>
  );
}
