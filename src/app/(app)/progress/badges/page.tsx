import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { loadProgress } from "@/lib/progress/load";
import { earnedBadges } from "@/lib/progress/compute";
import { BackLink, PageHeader } from "@/components/ui";
import { BadgeShelf } from "@/components/progress/progress-ui";

export const metadata: Metadata = { title: "Badges" };

export default async function BadgesPage() {
  const { supabase, user } = await requireUser();
  const loaded = await loadProgress(supabase, user.id);
  return (
    <div>
      <div className="mb-5"><BackLink href="/progress" label="Progress" /></div>
      {loaded ? (
        <>
          <PageHeader
            title="Badges"
            description={`${earnedBadges(loaded.progress.badges).length} of ${loaded.progress.badges.length} earned. Badges are private until you join a group. Nobody is ranked by them.`}
          />
          <BadgeShelf badges={loaded.progress.badges} />
        </>
      ) : (
        <>
          <PageHeader title="Badges" />
          <p className="text-muted">Progress tracking is being set up. Check back shortly.</p>
        </>
      )}
    </div>
  );
}
