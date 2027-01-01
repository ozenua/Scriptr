import { router } from "expo-router";
import { Heart } from "lucide-react-native";
import { Fragment, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar, ErrorLine } from "~/components/community";
import { Screen } from "~/components/screen";
import { Sheet } from "~/components/sheet";
import { BackButton, Card, Divider, Empty, Loading, T } from "~/components/ui";
import {
  REACTIONS, firstName, markNotificationsSeen, myNotifications, reactToEncouragement, sentAgo,
  type AppNotification, type Reaction,
} from "~/lib/community";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

/** Notifications: encouragements from friends, and their reactions to yours. Opening the list clears the count. */
export default function Notifications() {
  const { data, error, refreshing, refresh } = useLoad(myNotifications);
  const [open, setOpen] = useState<AppNotification | null>(null);
  // Keep the "new" dots for this visit, but clear the count on Home and Community.
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!seen && data?.some((n) => n.unread)) { setSeen(true); void markNotificationsSeen(); }
  }, [data, seen]);

  const title = (n: AppNotification) => n.kind === "encouragement"
    ? `${firstName(n.person_name)} encouraged you`
    : `${firstName(n.person_name)} reacted ${n.reaction ?? ""} to your encouragement`;

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <BackButton onPress={() => router.back()} />
        <T size={14} tone={color.secondary} style={{ flex: 1 }}>Home  /  Notifications</T>
      </View>
      <T size={28} weight="bold" style={{ marginTop: 22 }}>Notifications</T>

      {error ? <View style={{ marginTop: 24 }}><Empty title="Couldn't load notifications" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}
      {data && !data.length ? (
        <View style={{ marginTop: 24 }}><Empty title="Nothing yet" body="When a friend encourages you, it shows up here." /></View>
      ) : null}

      {data?.length ? (
        <Card style={{ marginTop: 24, paddingVertical: 4 }}>
          {data.map((n, i) => (
            <Fragment key={`${n.kind}-${n.id}`}>
              {i ? <Divider /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${title(n)}: ${n.message}${n.unread ? ", new" : ""}`}
                onPress={() => setOpen(n)}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, opacity: pressed ? 0.6 : 1 })}
              >
                <Avatar id={n.person} name={n.person_name} size={40} />
                <View style={{ flex: 1 }}>
                  <T size={15} weight={n.unread ? "semibold" : "regular"} lines={1}>{title(n)}</T>
                  <T size={13} tone={color.secondary} lines={1}>“{n.message}” · {sentAgo(n.created_at)}</T>
                </View>
                {n.kind === "encouragement" && n.reaction ? <T size={18}>{n.reaction}</T> : null}
                {n.unread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.accent }} /> : null}
              </Pressable>
            </Fragment>
          ))}
        </Card>
      ) : null}

      <NoteDrawer item={open} onClose={() => setOpen(null)} onReacted={refresh} />
    </Screen>
  );
}

/** Bottom drawer with the note. Encouragements get one emoji reaction; there are no text replies. */
function NoteDrawer({ item, onClose, onReacted }: { item: AppNotification | null; onClose: () => void; onReacted: () => void }) {
  const [shown, setShown] = useState<AppNotification | null>(item);
  const [picked, setPicked] = useState<Reaction | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (item) { setShown(item); setPicked(item.reaction); setErr(null); } }, [item]);
  if (!shown) return null;
  const name = firstName(shown.person_name);
  const mine = shown.kind === "reaction";

  const react = async (emoji: Reaction) => {
    if (busy || emoji === picked) return;
    const before = picked;
    setPicked(emoji); setBusy(true); setErr(null);
    try { await reactToEncouragement(shown.id, emoji); onReacted(); }
    catch (e) { setPicked(before); setErr(e instanceof Error ? e.message : "Couldn't send that."); }
    finally { setBusy(false); }
  };

  return (
    <Sheet visible={!!item} onClose={onClose} title={mine ? `${name} reacted` : `From ${name}`} action={{ label: "Done", onPress: onClose }}>
      <View style={{ borderRadius: 24, backgroundColor: color.accentSoft, padding: 20, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Avatar id={shown.person} name={shown.person_name} size={36} />
          <View style={{ flex: 1 }}>
            <T size={14} weight="semibold">{mine ? "You encouraged " + name : name + " encouraged you"}</T>
            <T size={12} tone={color.secondary}>{sentAgo(shown.created_at)}</T>
          </View>
          <Heart size={18} color={color.accent} fill={color.accent} />
        </View>
        <T size={20} weight="semibold" style={{ lineHeight: 28 }}>“{shown.message}”</T>
      </View>

      {mine ? (
        <View style={{ alignItems: "center", gap: 6 }}>
          <T size={44}>{shown.reaction}</T>
          <T size={14} tone={color.secondary}>{name} reacted to your encouragement.</T>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <T size={14} tone={color.secondary}>{picked ? `You reacted ${picked}. ${name} will see it.` : `Send ${name} a reaction`}</T>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {REACTIONS.map((e) => {
              const on = picked === e;
              return (
                <Pressable
                  key={e}
                  accessibilityRole="button"
                  accessibilityLabel={`React ${e}`}
                  accessibilityState={{ selected: on, disabled: busy }}
                  onPress={() => react(e)}
                  style={({ pressed }) => ({
                    width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center",
                    backgroundColor: on ? color.accentSoft : color.field, borderWidth: 2, borderColor: on ? color.accent : "transparent",
                    opacity: pressed ? 0.6 : 1, transform: [{ scale: on ? 1.08 : 1 }],
                  })}
                >
                  <T size={26}>{e}</T>
                </Pressable>
              );
            })}
          </View>
          <ErrorLine text={err} />
          <T size={12} tone={color.secondary}>Reactions only, no messages. It's a nudge back, not a chat.</T>
        </View>
      )}
    </Sheet>
  );
}
