import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { myNotifications } from "@/lib/community/encouragements";
import { NotificationList } from "@/components/community/encouragements";

export const metadata: Metadata = { title: "Notifications" };

/** Encouragements from friends, and their reactions to yours. */
export default async function NotificationsPage() {
  const { supabase } = await requireUser();
  const items = await myNotifications(supabase);
  return (
    <div className="mx-auto max-w-3xl tracking-[-0.02em]">
      <h1 className="mb-6 text-[28px] leading-tight font-bold">Notifications</h1>
      <NotificationList items={items} />
    </div>
  );
}
