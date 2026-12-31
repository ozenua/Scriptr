import type { Badge, Progress } from "@/lib/progress/compute";
import { ladderFor } from "@/lib/progress/badge-info";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Animated, Modal, Pressable, View } from "react-native";
import { markBadgesSeen, toGo } from "~/lib/progress";
import { color } from "~/theme";
import { BadgeCoin, GROUP } from "./badge-coin";
import { T } from "./ui";

/** The line under the badge name: what it was for, and how far into the next tier you already are. */
function story(b: Badge, p: Progress) {
  const next = ladderFor(p.badges, b.id).find((t) => !t.earnedOn);
  return next ? `${b.description}. Next is ${next.name}: ${toGo(next)}.` : `${b.description}. That's the top of this ladder.`;
}

/**
 * Figma "BADGE / earned": a card over a dim page with the coin in a soft halo,
 * "BADGE EARNED", the name and a line on what's next. Several new badges are shown
 * one after another; all are marked as seen when the last is closed.
 */
export function BadgeEarned({ badges, progress }: { badges: Badge[]; progress: Progress }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(badges.length > 0);
  const pop = useRef(new Animated.Value(0)).current;
  const b = badges[index];

  useEffect(() => {
    if (!open || !b) return;
    pop.setValue(0);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 9 }).start();
  }, [open, b, pop]);

  if (!b) return null;
  const g = GROUP[b.group];
  const last = index >= badges.length - 1;
  const close = () => {
    setOpen(false);
    markBadgesSeen(badges.map((x) => x.id)).catch(() => {});
  };
  const next = () => (last ? close() : setIndex(index + 1));

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 40 }}>
        {/* The scrim is its own layer, so the card's buttons stay reachable with VoiceOver. */}
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.45)" }} />
        <Animated.View
          accessibilityViewIsModal
          style={{
            width: "100%", maxWidth: 313, backgroundColor: color.surface, borderRadius: 32, paddingTop: 32, paddingBottom: 18, paddingHorizontal: 24, alignItems: "center",
            opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
          }}
        >
          <View style={{ width: 132, height: 132, borderRadius: 66, backgroundColor: g.soft, alignItems: "center", justifyContent: "center" }}>
            <BadgeCoin group={b.group} size={104} />
          </View>
          <T size={11} weight="semibold" tone={g.ink} style={{ marginTop: 18 }}>
            {badges.length > 1 ? `BADGE ${index + 1} OF ${badges.length}` : "BADGE EARNED"}
          </T>
          <T size={26} weight="bold" style={{ marginTop: 6, textAlign: "center" }}>{b.name}</T>
          <T size={15} tone={color.secondary} style={{ marginTop: 8, textAlign: "center", lineHeight: 22 }}>{story(b, progress)}</T>
          <Pressable
            accessibilityRole="button"
            onPress={next}
            style={({ pressed }) => ({ marginTop: 24, alignSelf: "stretch", height: 56, borderRadius: 16, backgroundColor: "#191919", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}
          >
            <T size={16} weight="semibold" tone={color.onInverse}>{last ? "Keep writing" : "Next badge"}</T>
          </Pressable>
          {!last ? (
            <Pressable accessibilityRole="button" onPress={close} hitSlop={8} style={{ marginTop: 14 }}>
              <T size={14} weight="medium" tone={color.secondary}>Skip the rest</T>
            </Pressable>
          ) : <View style={{ height: 6 }} />}
        </Animated.View>
      </View>
    </Modal>
  );
}
