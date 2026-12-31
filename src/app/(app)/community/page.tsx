import Link from "next/link";
import type { Metadata } from "next";
import { ChevronRight, Plus, UserPlus } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadCommunity } from "@/lib/community/load";
import { localToday } from "@/lib/queries";
import { challengeStatus, groupShare, scoreChallenge } from "@/lib/community/challenges";
import { PageHeader, Tabs, cardLinkClass, cx } from "@/components/ui";
import { DrawerButton } from "@/components/drawer";
import { plural } from "@/lib/format";
import { Avatar, AvatarStack } from "@/components/community/avatar";
import { AddFriends } from "@/components/community/add-friends";
import { RemoveFriendButton, RespondButtons } from "@/components/community/friend-actions";
import { CreateGroupForm, JoinGroupForm } from "@/components/community/group-forms";
import { Bar, StreakText, WeekDots } from "@/components/community/people";

export const metadata: Metadata = { title: "Community" };

type Loaded = NonNullable<Awaited<ReturnType<typeof loadCommunity>>>;

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { supabase, user } = await requireUser();
  const [c, { data: prefs }] = await Promise.all([
    loadCommunity(supabase, user.id),
    supabase.from("user_preferences").select("timezone").eq("user_id", user.id).maybeSingle(),
  ]);
  if (!c) {
    return (
      <div className="space-y-6">
        <PageHeader title="Community" />
        <p className="text-muted">Friends and groups are being set up. Check back shortly.</p>
      </div>
    );
  }
  const today = localToday(prefs?.timezone ?? "UTC");
  const friendsTab = tab === "friends";
  const empty = !c.groups.length && !c.friends.length && !c.incoming.length && !c.outgoing.length;

  return (
    <div className="mx-auto max-w-3xl tracking-[-0.02em]">
      <h1 className="mb-6 text-[28px] leading-tight font-bold">Community</h1>

      {empty ? (
        <EmptyCommunity c={c} />
      ) : (
        <>
          <Tabs
            label="Community"
            items={[
              { href: "/community", label: "Groups", active: !friendsTab },
              { href: "/community?tab=friends", label: c.incoming.length ? `Friends · ${c.incoming.length}` : "Friends", active: friendsTab },
            ]}
          />
          {friendsTab ? <FriendsTab c={c} /> : <GroupsTab c={c} today={today} me={user.id} />}
        </>
      )}
    </div>
  );
}

function AddFriendsButton({ c, variant = "secondary", label = "Add friends", className }: { c: Loaded; variant?: "primary" | "secondary"; label?: React.ReactNode; className?: string }) {
  if (!c.profile) return null;
  return (
    <DrawerButton
      label={label}
      icon={className ? null : <UserPlus className="size-4" aria-hidden />}
      size="sm"
      variant={variant}
      className={className}
      title="Add friends"
      description="Find people by email or phone, or send your invite link."
    >
      <AddFriends friendCode={c.profile.friend_code} hasPhone={!!c.profile.phone} />
      <p className="mt-4 text-xs text-muted">
        Choose whether people can find you by email or phone in <Link href="/settings#contact" className="text-accent hover:underline">Settings</Link>.
      </p>
    </DrawerButton>
  );
}

function NewGroupButton({ label = "New group", variant = "secondary", className }: { label?: string; variant?: "primary" | "secondary"; className?: string }) {
  return (
    <DrawerButton
      label={label}
      icon={className ? null : <Plus className="size-4" aria-hidden />}
      size="sm"
      variant={variant}
      className={className}
      title="New group"
      description="Run shared challenges together. Joining shares nothing until you share a note."
    >
      <CreateGroupForm />
    </DrawerButton>
  );
}

const bigButton = "h-14 w-full rounded-2xl px-4 text-base font-medium transition-colors";
const dashedRow =
  "flex h-16 w-full items-center justify-center gap-2 rounded-[24px] border-2 border-dashed border-line-strong text-[15px] font-medium text-ink-secondary hover:border-ink-faint hover:text-ink";

function EmptyCommunity({ c }: { c: Loaded }) {
  return (
    <section className="flex flex-col items-center pt-16 text-center">
      <div className="flex items-center" aria-hidden>
        <span className="grid size-10 place-items-center rounded-full bg-study font-semibold text-white">G</span>
        <span className="-mx-2 grid size-14 place-items-center rounded-full bg-coral text-xl font-semibold text-white ring-4 ring-page">S</span>
        <span className="grid size-10 place-items-center rounded-full bg-[#0aa5f0] font-semibold text-white">T</span>
      </div>
      <h2 className="mt-6 text-xl font-semibold">Better with company</h2>
      <p className="mt-1.5 max-w-sm text-[15px] text-ink-secondary">
        Start a group for your Bible study, or add a friend. You will see each other&apos;s weeks, never each other&apos;s notes, unless you share one.
      </p>
      <div className="mt-8 w-full max-w-sm space-y-2.5">
        <NewGroupButton label="Create a group" className={cx(bigButton, "bg-inverse text-on-inverse hover:bg-inverse/90")} />
        <AddFriendsButton c={c} className={cx(bigButton, "bg-hairline text-ink hover:bg-sunken-hover")} />
      </div>
      <div className="mt-3">
        <DrawerButton label="Join with a code" variant="ghost" size="sm" title="Join a group" description="Paste the invite link or code someone sent you.">
          <JoinGroupForm />
        </DrawerButton>
      </div>
    </section>
  );
}

function GroupsTab({ c, today, me }: { c: Loaded; today: string; me: string }) {
  return (
    <section aria-label="Groups">
      <div className="mb-4 flex justify-end">
        <DrawerButton label="Join with a code" variant="ghost" size="sm" title="Join a group" description="Paste the invite link or code someone sent you.">
          <JoinGroupForm />
        </DrawerButton>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {c.groups.map((g) => {
          const ch =
            c.challenges.find((x) => x.group_id === g.id && challengeStatus(x, today) === "active") ??
            c.challenges.find((x) => x.group_id === g.id && challengeStatus(x, today) === "upcoming");
          const standings = ch ? g.people.map((m) => scoreChallenge(ch, m.user_id, c.progress.get(m.user_id)?.days ?? [], today)) : [];
          const mine = standings.find((s) => s.userId === me);
          const unit = ch?.kind === "notes" ? "notes" : ch?.kind === "weekly_days" ? "weeks" : "days";
          return (
            <li key={g.id}>
              <Link href={`/community/groups/${g.id}`} className={cx(cardLinkClass, "flex h-full flex-col gap-4 rounded-[24px]")}>
                <span className="flex items-center gap-3">
                  <Avatar name={g.name} id={g.id} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] font-semibold">{g.name}</span>
                    <span className="block text-[13px] text-ink-faint">
                      {plural(g.members, "member")}
                      {g.role === "owner" ? " · Owner" : g.role === "admin" ? " · Admin" : ""}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-faint" aria-hidden />
                </span>
                {ch ? (
                  <span className="block rounded-2xl bg-sunken p-3.5">
                    <span className="block text-[11px] font-medium text-ink-faint uppercase">Current challenge</span>
                    <span className="mt-1 block truncate text-[15px] font-semibold">{ch.title}</span>
                    {challengeStatus(ch, today) === "upcoming" ? (
                      <span className="mt-1 block text-xs text-ink-secondary">Starts soon</span>
                    ) : (
                      <>
                        <Bar className="mt-2.5" onSunken value={mine?.done ?? 0} max={mine?.needed ?? 1} done={mine?.complete} label="Your progress" />
                        <span className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs whitespace-nowrap text-ink-secondary">
                          <span className="tabular-nums">{mine ? `You: ${Math.min(mine.done, mine.needed)} of ${mine.needed} ${unit}` : "You're not in this one"}</span>
                          <span className="tabular-nums">{groupShare(standings)}% as a group</span>
                        </span>
                      </>
                    )}
                  </span>
                ) : (
                  <span className="block rounded-2xl border border-dashed border-line-strong p-3.5 text-xs text-ink-secondary">No challenge running</span>
                )}
                <span className="mt-auto">
                  <AvatarStack people={g.people} />
                </span>
              </Link>
            </li>
          );
        })}
        <li className="sm:col-span-2">
          <DrawerButton
            label={c.groups.length ? "New group" : "Start a group for your Bible study, fellowship or church team"}
            icon={<Plus className="size-4" aria-hidden />}
            className={dashedRow}
            title="New group"
            description="Run shared challenges together. Joining shares nothing until you share a note."
          >
            <CreateGroupForm />
          </DrawerButton>
        </li>
      </ul>
    </section>
  );
}

function FriendsTab({ c }: { c: Loaded }) {
  // Alphabetical: friends aren't ordered by how well they're doing.
  const friends = [...c.friends].sort((a, b) => (a.full_name || "").localeCompare(b.full_name || ""));
  return (
    <div className="space-y-8">
      {c.incoming.length ? (
        <section aria-labelledby="req-h" className="rounded-[24px] bg-study p-1">
          <h2 id="req-h" className="px-4 pt-3 pb-2 text-[15px] font-semibold text-white">
            {c.incoming.length === 1 ? "1 friend request" : `${c.incoming.length} friend requests`}
          </h2>
          <ul className="divide-y divide-hairline overflow-hidden rounded-[20px] bg-surface">
            {c.incoming.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Avatar name={f.full_name} id={f.id} />
                <p className="min-w-0 flex-1"><span className="font-medium">{f.full_name || "Someone"}</span> <span className="text-ink-secondary">wants to be friends</span></p>
                <RespondButtons id={f.id} name={f.full_name} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="friends-h">
        <h2 id="friends-h" className="sr-only">Friends</h2>
        {friends.length ? (
          <ul className="divide-y divide-hairline overflow-hidden rounded-[24px] bg-surface">
            {friends.map((f) => {
              const p = c.progress.get(f.id);
              return (
                <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                  <Avatar name={f.full_name} id={f.id} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{f.full_name || "Scriptr user"}</p>
                    <StreakText p={p} />
                  </div>
                  <div className="order-last w-full pl-15 sm:order-none sm:w-auto sm:pl-0">
                    <WeekDots p={p} />
                  </div>
                  <RemoveFriendButton id={f.id} name={f.full_name} />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-[24px] bg-surface p-6 text-sm text-ink-secondary">
            No friends yet. Find someone by email or phone, or send them your invite link.
          </p>
        )}
        <div className="mt-3">
          <AddFriendsButton c={c} className={dashedRow} label={<><Plus className="size-4" aria-hidden /> Add friends</>} />
        </div>
        <p className="mt-3 text-xs text-ink-secondary">
          Friends see your name, streak, which days you wrote this week, and your badges. Never your notes, scriptures or tags.
        </p>
      </section>

      {c.outgoing.length ? (
        <section aria-labelledby="wait-h">
          <h2 id="wait-h" className="mb-2 text-[11px] font-semibold tracking-[0.06em] text-ink-secondary uppercase">Waiting for a reply</h2>
          <ul className="divide-y divide-hairline overflow-hidden rounded-[24px] bg-surface">
            {c.outgoing.map((f) => (
              <li key={f.id} className="flex items-center gap-3 px-5 py-3">
                <Avatar name={f.full_name} id={f.id} size={32} />
                <span className="min-w-0 flex-1 truncate text-sm">{f.full_name}</span>
                <RemoveFriendButton id={f.id} name={f.full_name} pending />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
