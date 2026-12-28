import Link from "next/link";
import type { Metadata } from "next";
import { Users } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadCommunity } from "@/lib/community/load";
import { PageHeader } from "@/components/ui";
import { plural } from "@/lib/format";
import { Avatar } from "@/components/community/avatar";
import { AddFriends } from "@/components/community/add-friends";
import { RemoveFriendButton, RespondButtons } from "@/components/community/friend-actions";
import { CreateGroupForm, JoinGroupForm } from "@/components/community/group-forms";
import { ProgressLine } from "@/components/community/progress-line";

export const metadata: Metadata = { title: "Community" };

export default async function CommunityPage() {
  const { supabase, user } = await requireUser();
  const c = await loadCommunity(supabase, user.id);
  if (!c) {
    return (
      <div className="space-y-6">
        <PageHeader title="Community" />
        <p className="text-muted">Friends and groups are being set up. Check back shortly.</p>
      </div>
    );
  }
  // Friends who showed up today first, then by streak.
  const friends = [...c.friends].sort((a, b) => {
    const pa = c.progress.get(a.id)?.progress.streak, pb = c.progress.get(b.id)?.progress.streak;
    return Number(pb?.status === "done") - Number(pa?.status === "done") || (pb?.current ?? 0) - (pa?.current ?? 0) || a.full_name.localeCompare(b.full_name);
  });

  return (
    <div className="space-y-12">
      <PageHeader
        title="Community"
        description="Encourage one another. Friends and groups see your streak, weekly progress and badges, never your notes, unless you share one into a group."
      />

      {c.incoming.length ? (
        <section aria-labelledby="req-h">
          <h2 id="req-h" className="mb-3 font-serif text-xl">Friend requests</h2>
          <ul className="divide-y divide-line rounded-xl border border-[var(--heat-2)]/60 bg-surface">
            {c.incoming.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Avatar name={f.full_name} id={f.id} />
                <p className="min-w-0 flex-1"><span className="font-medium">{f.full_name || "Someone"}</span> <span className="text-muted">wants to be friends</span></p>
                <RespondButtons id={f.id} name={f.full_name} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-12 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="friends-h">
          <h2 id="friends-h" className="mb-3 font-serif text-xl">Friends</h2>
          {friends.length ? (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {friends.map((f) => (
                <li key={f.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar name={f.full_name} id={f.id} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{f.full_name || "Scriptr user"}</p>
                    <ProgressLine p={c.progress.get(f.id)} />
                  </div>
                  <RemoveFriendButton id={f.id} name={f.full_name} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-line-strong p-6 text-sm text-muted">
              No friends yet. Find someone by email or phone, or send them your invite link.
            </p>
          )}

          {c.outgoing.length ? (
            <div className="mt-6">
              <h3 className="mb-2 text-sm font-medium text-ink-2">Waiting for a reply</h3>
              <ul className="space-y-2">
                {c.outgoing.map((f) => (
                  <li key={f.id} className="flex items-center gap-3">
                    <Avatar name={f.full_name} id={f.id} size={28} />
                    <span className="min-w-0 flex-1 truncate text-sm">{f.full_name}</span>
                    <RemoveFriendButton id={f.id} name={f.full_name} pending />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="add-h">
          <h2 id="add-h" className="mb-3 font-serif text-xl">Add friends</h2>
          <div className="rounded-xl border border-line bg-surface p-4">
            {c.profile ? <AddFriends friendCode={c.profile.friend_code} hasPhone={!!c.profile.phone} /> : null}
          </div>
          <p className="mt-2 text-xs text-muted">
            Choose whether people can find you by email or phone in <Link href="/settings#contact" className="text-accent hover:underline">Settings</Link>.
          </p>
        </section>
      </div>

      <section aria-labelledby="groups-h">
        <h2 id="groups-h" className="mb-3 font-serif text-xl">Groups</h2>
        <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
          <div>
            {c.groups.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {c.groups.map((g) => (
                  <li key={g.id}>
                    <Link href={`/community/groups/${g.id}`} className="flex h-full flex-col rounded-xl border border-line bg-surface p-4 hover:bg-surface-2/50">
                      <span className="flex items-center gap-2 font-medium">
                        <Users className="size-4 text-accent" aria-hidden /> {g.name}
                      </span>
                      {g.description ? <span className="mt-1 line-clamp-2 text-sm text-ink-2">{g.description}</span> : null}
                      <span className="mt-auto pt-2 text-xs text-muted">
                        {plural(g.members, "member")}
                        {g.role !== "member" ? ` · ${g.role === "owner" ? "You own this group" : "You're an admin"}` : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-line-strong p-6 text-sm text-muted">
                Start a group for your Bible study, house fellowship or church team, then run shared challenges together.
              </p>
            )}
          </div>
          <div className="space-y-6 rounded-xl border border-line bg-surface p-4">
            <JoinGroupForm />
            <div className="border-t border-line pt-4">
              <h3 className="mb-3 text-sm font-medium text-ink-2">Start a new group</h3>
              <CreateGroupForm />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
