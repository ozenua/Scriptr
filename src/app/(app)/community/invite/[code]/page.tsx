import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui";
import { Avatar } from "@/components/community/avatar";
import { AcceptInvite } from "@/components/community/accept-invite";
import { firstName } from "@/lib/community/names";

export const metadata: Metadata = { title: "Friend invite" };

export default async function FriendInvite({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("profile_by_code", { code });
  const p = (data as { id: string; full_name: string; relation: string }[] | null)?.[0];

  if (!p) {
    return (
      <EmptyState title="This invite link doesn't work" action={<Link className="text-accent hover:underline" href="/community">Go to Community</Link>}>
        <p>It may have been replaced with a new one. Ask your friend to send their link again.</p>
      </EmptyState>
    );
  }
  const name = p.full_name || "Your friend";
  return (
    <div className="mx-auto mt-4 max-w-md rounded-[28px] bg-surface px-6 py-10 text-center sm:px-10">
      <div className="flex justify-center"><Avatar name={name} id={p.id} size={64} /></div>
      {p.relation === "self" ? (
        <>
          <h1 className="mt-4 text-2xl font-bold">This is your invite link</h1>
          <p className="mt-2 text-sm text-ink-secondary">Send it to friends so they can add you.</p>
          <Link href="/community" className="mt-4 inline-block text-accent hover:underline">Back to Community</Link>
        </>
      ) : p.relation === "friend" ? (
        <>
          <h1 className="mt-4 text-2xl font-bold">You and {firstName(name)} are friends</h1>
          <Link href="/community" className="mt-4 inline-block text-accent hover:underline">See your friends</Link>
        </>
      ) : (
        <>
          <h1 className="mt-4 text-2xl font-bold">{name} invited you</h1>
          <p className="mt-2 mb-5 text-sm text-ink-secondary">
            Become friends to encourage each other. You&apos;ll see each other&apos;s streaks, weekly progress and badges. Your notes stay private.
          </p>
          <AcceptInvite kind="friend" code={code} label={`Add ${firstName(name)} as a friend`} />
        </>
      )}
    </div>
  );
}
