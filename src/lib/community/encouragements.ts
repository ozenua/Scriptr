import type { SupabaseClient } from "@supabase/supabase-js";

export const REACTIONS = ["🙏", "❤️", "🙌", "😊", "🔥"] as const;
export type Reaction = (typeof REACTIONS)[number];

/** An encouragement you received, or a friend's reaction to one you sent. */
export interface AppNotification {
  id: string;
  kind: "encouragement" | "reaction";
  person: string;
  person_name: string;
  message: string;
  reaction: Reaction | null;
  created_at: string;
  unread: boolean;
}

const missing = (m?: string) => /schema cache|does not exist|could not find/i.test(m ?? "");

/** Newest first. Before migration 20270101000001 runs, falls back to received encouragements. */
export async function myNotifications(supabase: SupabaseClient): Promise<AppNotification[]> {
  const { data, error } = await supabase.rpc("my_notifications");
  if (!error) return (data ?? []) as AppNotification[];
  if (!missing(error.message)) return [];
  const old = await supabase.rpc("my_encouragements");
  if (old.error) return [];
  return ((old.data ?? []) as { id: string; sender: string; sender_name: string; message: string; created_at: string; seen_at: string | null }[]).map((e) => ({
    id: e.id, kind: "encouragement", person: e.sender, person_name: e.sender_name, message: e.message, reaction: null, created_at: e.created_at, unread: !e.seen_at,
  }));
}

/** "just now", "3h ago", "yesterday", "12 Dec". */
export function sentAgo(iso: string, now = new Date()) {
  const mins = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  if (hours < 48) return "yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
