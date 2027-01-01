"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { Avatar } from "@/components/community/avatar";
import { Drawer } from "@/components/drawer";
import { cx } from "@/components/ui";
import { markNotificationsSeen, reactToEncouragement } from "@/app/actions/community";
import { firstName } from "@/lib/community/names";
import { REACTIONS, sentAgo, type AppNotification, type Reaction } from "@/lib/community/encouragements";

const title = (n: AppNotification) =>
  n.kind === "encouragement"
    ? `${firstName(n.person_name)} encouraged you`
    : `${firstName(n.person_name)} reacted ${n.reaction ?? ""} to your encouragement`;

/** The Notifications list. Opening it clears the count; tapping a row opens the note in a drawer. */
export function NotificationList({ items }: { items: AppNotification[] }) {
  const [open, setOpen] = useState<AppNotification | null>(null);
  const hasNew = items.some((n) => n.unread);
  // Clear the count on Home; the "new" dots stay for this visit.
  useEffect(() => { if (hasNew) void markNotificationsSeen(); }, [hasNew]);

  if (!items.length) {
    return (
      <div className="rounded-[24px] bg-surface px-6 py-10 text-center">
        <p className="font-semibold">Nothing yet</p>
        <p className="mt-1 text-sm text-ink-secondary">When a friend encourages you, it shows up here.</p>
      </div>
    );
  }
  return (
    <>
      <ul className="divide-y divide-hairline overflow-hidden rounded-[24px] bg-surface">
        {items.map((n) => (
          <li key={`${n.kind}-${n.id}`}>
            <button type="button" onClick={() => setOpen(n)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-sunken">
              <Avatar name={n.person_name} id={n.person} size={40} />
              <span className="min-w-0 flex-1">
                <span className={cx("block truncate text-[15px]", n.unread && "font-semibold")}>{title(n)}</span>
                <span className="block truncate text-[13px] text-ink-secondary">“{n.message}” · {sentAgo(n.created_at)}</span>
              </span>
              {n.kind === "encouragement" && n.reaction ? <span className="text-lg" aria-label={`You reacted ${n.reaction}`}>{n.reaction}</span> : null}
              {n.unread ? <span className="size-2 rounded-full bg-accent" aria-label="New" /> : null}
            </button>
          </li>
        ))}
      </ul>
      <NoteDrawer item={open} onClose={() => setOpen(null)} />
    </>
  );
}

/** Bottom drawer with the note. Encouragements get one emoji reaction; there are no text replies. */
function NoteDrawer({ item, onClose }: { item: AppNotification | null; onClose: () => void }) {
  const [shown, setShown] = useState<AppNotification | null>(item);
  const [picked, setPicked] = useState<Reaction | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  useEffect(() => { if (item) { setShown(item); setPicked(item.reaction); setErr(null); } }, [item]);

  const name = shown ? firstName(shown.person_name) : "";
  const mine = shown?.kind === "reaction";
  const react = (emoji: Reaction) => {
    if (!shown || busy || emoji === picked) return;
    const before = picked;
    setPicked(emoji);
    setErr(null);
    start(async () => {
      const r = await reactToEncouragement(shown.id, emoji);
      if ("error" in r) { setPicked(before); setErr(r.error); } else router.refresh();
    });
  };

  return (
    <Drawer open={!!item} onClose={onClose} title={mine ? `${name} reacted` : `From ${name}`}>
      {shown ? (
        <div className="space-y-6">
          <div className="space-y-3 rounded-[24px] bg-accent-soft p-5">
            <div className="flex items-center gap-3">
              <Avatar name={shown.person_name} id={shown.person} size={36} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{mine ? `You encouraged ${name}` : `${name} encouraged you`}</p>
                <p className="text-[12px] text-ink-secondary">{sentAgo(shown.created_at)}</p>
              </div>
              <Heart className="size-[18px] fill-accent text-accent" aria-hidden />
            </div>
            <p className="text-[20px] leading-snug font-semibold">“{shown.message}”</p>
          </div>

          {mine ? (
            <div className="text-center">
              <p className="text-[44px] leading-none">{shown.reaction}</p>
              <p className="mt-2 text-[14px] text-ink-secondary">{name} reacted to your encouragement.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[14px] text-ink-secondary" aria-live="polite">{picked ? `You reacted ${picked}. ${name} will see it.` : `Send ${name} a reaction`}</p>
              <div className="flex justify-between gap-2" role="group" aria-label="Reactions">
                {REACTIONS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => react(e)}
                    disabled={busy}
                    aria-pressed={picked === e}
                    aria-label={`React ${e}`}
                    className={cx(
                      "grid size-14 place-items-center rounded-full border-2 text-[26px] transition-transform",
                      picked === e ? "scale-110 border-accent bg-accent-soft" : "border-transparent bg-sunken hover:bg-sunken-hover",
                    )}
                  >
                    {e}
                  </button>
                ))}
              </div>
              {err ? <p className="text-[13px] text-danger" role="alert">{err}</p> : null}
              <p className="text-[12px] text-ink-secondary">Reactions only, no messages. It’s a nudge back, not a chat.</p>
            </div>
          )}
        </div>
      ) : null}
    </Drawer>
  );
}
