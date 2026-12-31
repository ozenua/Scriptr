import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trophy, UserPlus } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadGroup } from "@/lib/community/load";
import { localToday } from "@/lib/queries";
import { challengeStatus, describeChallenge, groupShare, scoreChallenge, type Challenge } from "@/lib/community/challenges";
import { formatDate, plural } from "@/lib/format";
import { BackLink, cardLinkClass, cx } from "@/components/ui";
import { DrawerButton } from "@/components/drawer";
import { NOTE_TYPE_LABEL, noteTitle } from "@/lib/types";
import { Avatar, AvatarStack } from "@/components/community/avatar";
import { CopyLink } from "@/components/community/copy-link";
import { Bar, StreakText, WeekDots } from "@/components/community/people";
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
    <div className="space-y-8">
      <div>
        <BackLink href="/community" label="Community" />
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[28px] leading-tight font-bold lg:text-[30px]">{g.group.name}</h1>
            {g.group.description ? <p className="mt-1 max-w-2xl text-ink-secondary">{g.group.description}</p> : null}
          </div>
          <div className="flex items-center gap-3">
            <AvatarStack people={g.members} max={5} size={32} />
            <span className="text-sm text-ink-secondary">{plural(g.members.length, "member")}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
        <section aria-labelledby="ch-h">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="ch-h" className="text-lg font-semibold">Challenges</h2>
            {isAdmin ? (
              <DrawerButton
                label="New challenge"
                icon={<Trophy className="size-4" aria-hidden />}
                size="sm"
                variant={current.length ? "secondary" : "primary"}
                title="New challenge"
                description="A consistency goal for everyone. Nobody is ranked."
              >
                <ChallengeForm groupId={id} today={today} />
              </DrawerButton>
            ) : null}
          </div>
          {current.length ? (
            <div className="space-y-4">
              {current.map((c) => (
                <ChallengeCard key={c.id} c={c} today={today} g={g} nameOf={nameOf} me={user.id} canRemove={role === "owner" || c.created_by === user.id} />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-line-strong p-6 text-sm text-ink-secondary">
              {isAdmin ? "No challenge running. Start one to build a rhythm together." : "No challenge running right now."}
            </p>
          )}
          {finished.length ? (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-medium text-ink-secondary hover:text-ink">Finished challenges ({finished.length})</summary>
              <div className="mt-3 space-y-4">
                {finished.map((c) => (
                  <ChallengeCard key={c.id} c={c} today={today} g={g} nameOf={nameOf} me={user.id} canRemove={role === "owner" || c.created_by === user.id} />
                ))}
              </div>
            </details>
          ) : null}
        </section>

        <section aria-labelledby="mem-h">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="mem-h" className="text-lg font-semibold">Members</h2>
            <DrawerButton label="Invite" icon={<UserPlus className="size-4" aria-hidden />} size="sm" title="Invite people" description="Anyone with this link can join the group.">
              <CopyLink path={`/community/join/${g.group.invite_code}`} label="Group invite link" shareText={`Join “${g.group.name}” on Scriptr.`} />
              <p className="mt-3 text-sm text-ink-secondary">
                Or share the code <span className="font-mono font-semibold tracking-wider text-ink">{g.group.invite_code}</span>
              </p>
              {isAdmin ? <div className="mt-5"><NewInviteLink groupId={id} /></div> : null}
            </DrawerButton>
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-xl bg-surface">
            {g.members.map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                <Avatar name={m.full_name} id={m.user_id} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-medium">
                    <span className="truncate">{m.full_name || "Member"}{m.user_id === user.id ? <span className="text-ink-secondary"> (you)</span> : null}</span>
                    {m.role !== "member" ? <span className="shrink-0 rounded-full bg-sunken px-2 py-0.5 text-xs font-medium text-ink-secondary">{m.role === "owner" ? "Owner" : "Admin"}</span> : null}
                  </p>
                  <StreakText p={g.progress.get(m.user_id)} />
                </div>
                <div className="order-last w-full pl-15 sm:order-none sm:w-auto sm:pl-0">
                  <WeekDots p={g.progress.get(m.user_id)} />
                </div>
                {m.user_id !== user.id ? (
                  <MemberControls groupId={id} userId={m.user_id} name={m.full_name} role={m.role} canManage={isAdmin} canSetRoles={role === "owner"} />
                ) : null}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-secondary">Listed in the order people joined. Progress, not a leaderboard: nobody is ranked.</p>
        </section>
      </div>

      <section aria-labelledby="notes-h">
        <h2 id="notes-h" className="text-lg font-semibold">Shared notes</h2>
        <p className="mt-0.5 mb-3 text-sm text-ink-secondary">Joining shares nothing. To share one of yours, open the note and choose <strong className="font-medium text-ink">Share with a group</strong>.</p>
        {g.notes.length ? (
          <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {g.notes.map((n) => (
              <li key={n.note_id} className="relative">
                <Link href={`/community/groups/${id}/notes/${n.note_id}`} className={cx(cardLinkClass, "flex h-full flex-col")}>
                  <span className="flex items-center gap-1.5 text-xs text-ink-secondary">
                    {NOTE_TYPE_LABEL[n.note_type]} · {formatDate(n.note_date, { day: "numeric", month: "short" })}
                  </span>
                  <span className="mt-1.5 line-clamp-2 font-semibold">{noteTitle(n)}</span>
                  {n.excerpt ? <span className="mt-1 line-clamp-2 text-sm text-ink-secondary">{n.excerpt}</span> : null}
                  <span className="mt-auto flex items-center gap-2 pt-4 text-sm">
                    <Avatar name={n.author_name} id={n.author_id} size={24} />
                    <span className="truncate">{n.author_id === user.id ? "You" : n.author_name}</span>
                  </span>
                </Link>
                {n.author_id === user.id || role === "owner" ? (
                  <div className="absolute right-3 bottom-3"><UnshareButton groupId={id} noteId={n.note_id} mine={n.author_id === user.id} /></div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-line-strong p-6 text-sm text-ink-secondary">Nothing shared yet.</p>
        )}
      </section>

      <section aria-labelledby="set-h" className="max-w-[720px]">
        <h2 id="set-h" className="mb-2 px-1 text-[11px] font-semibold tracking-[0.06em] text-ink-secondary uppercase">{isAdmin ? "Group settings" : "Membership"}</h2>
        <div className="rounded-xl bg-surface p-5">
          {isAdmin ? <GroupSettings groupId={id} name={g.group.name} description={g.group.description} isOwner={role === "owner"} /> : <LeaveGroupButton groupId={id} />}
        </div>
      </section>
    </div>
  );
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadGroup>>>;

function ChallengeCard({ c, today, g, nameOf, me, canRemove }: { c: Challenge; today: string; g: Loaded; nameOf: Map<string, string>; me: string; canRemove: boolean }) {
  const status = challengeStatus(c, today);
  // Join order, never sorted by progress.
  const standings = g.members.map((m) => scoreChallenge(c, m.user_id, g.progress.get(m.user_id)?.days ?? [], today));
  const mine = standings.find((s) => s.userId === me);
  const unit = c.kind === "weekly_days" ? "weeks" : c.kind === "active_days" ? "days" : "notes";
  return (
    <article className="rounded-xl bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{c.title}</h3>
          <p className="text-sm text-ink-secondary">
            {describeChallenge(c)} · {formatDate(c.start_date, { day: "numeric", month: "short" })} – {formatDate(c.end_date, { day: "numeric", month: "short" })}
            {status === "upcoming" ? " · Starts soon" : status === "finished" ? " · Finished" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-sunken px-2.5 py-1 text-xs font-semibold tabular-nums">{groupShare(standings)}% as a group</span>
          {canRemove ? <DeleteChallengeButton groupId={c.group_id} challengeId={c.id} title={c.title} /> : null}
        </div>
      </div>

      {mine ? (
        <div className="mt-5">
          <p className="mb-2 text-[11px] font-semibold tracking-[0.06em] text-ink-secondary uppercase">Your {unit}</p>
          {mine.needed <= 40 ? (
            <ol className="flex flex-wrap gap-1.5" aria-label={`${Math.min(mine.done, mine.needed)} of ${mine.needed} ${unit}`}>
              {Array.from({ length: mine.needed }, (_, i) => (
                <li key={i} className={cx("size-4 rounded-full", i < mine.done ? (mine.complete ? "bg-ok" : "bg-coral") : "bg-sunken")} />
              ))}
            </ol>
          ) : (
            <Bar value={mine.done} max={mine.needed} done={mine.complete} label="Your progress" />
          )}
          <p className="mt-2 text-sm text-ink-secondary tabular-nums">
            {mine.complete ? "You finished this one." : `${Math.min(mine.done, mine.needed)} of ${mine.needed} ${unit}`}
            {c.kind === "weekly_days" && mine.thisWeek !== undefined && !mine.complete ? ` · ${mine.thisWeek} of ${c.target} days this week` : ""}
          </p>
        </div>
      ) : null}

      <p className="mt-5 mb-2 text-[11px] font-semibold tracking-[0.06em] text-ink-secondary uppercase">Everyone</p>
      <ul className="space-y-3">
        {standings.map((s) => (
          <li key={s.userId} className="flex items-center gap-3">
            <span className={cx("w-28 shrink-0 truncate text-sm sm:w-36", s.userId === me && "font-medium")}>{nameOf.get(s.userId)}{s.userId === me ? " (you)" : ""}</span>
            <Bar className="flex-1" value={s.done} max={s.needed} done={s.complete} label={`${nameOf.get(s.userId)}: ${s.done} of ${s.needed}`} />
            <span className="w-16 shrink-0 text-right text-xs text-ink-secondary tabular-nums">{s.complete ? "Done" : `${s.done}/${s.needed}`}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-ink-secondary">Everyone sees these bars. Nobody sees what anyone wrote.</p>
    </article>
  );
}
