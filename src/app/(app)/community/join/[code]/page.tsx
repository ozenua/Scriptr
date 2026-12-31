import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui";
import { AcceptInvite } from "@/components/community/accept-invite";
import { plural } from "@/lib/format";

export const metadata: Metadata = { title: "Group invite" };

export default async function GroupInvite({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("group_by_code", { code });
  const g = (data as { id: string; name: string; description: string; members: number; is_member: boolean }[] | null)?.[0];
  if (!g) {
    return (
      <EmptyState title="This group invite doesn't work" action={<Link className="text-accent hover:underline" href="/community">Go to Community</Link>}>
        <p>The group may have a new link, or it no longer exists. Ask whoever invited you for a fresh link.</p>
      </EmptyState>
    );
  }
  if (g.is_member) redirect(`/community/groups/${g.id}`);
  return (
    <div className="mx-auto mt-4 max-w-md rounded-[28px] bg-surface px-6 py-10 text-center sm:px-10">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-accent-soft text-accent"><Users className="size-7" aria-hidden /></span>
      <h1 className="mt-4 text-2xl font-bold">Join {g.name}</h1>
      {g.description ? <p className="mt-2 text-ink-2">{g.description}</p> : null}
      <p className="mt-2 mb-5 text-sm text-ink-secondary">
        {plural(Number(g.members), "member")}. Members see each other&apos;s streaks, weekly progress, badges and challenge standing. Your notes stay private unless you share one with the group.
      </p>
      <AcceptInvite kind="group" code={code} label="Join group" />
    </div>
  );
}
