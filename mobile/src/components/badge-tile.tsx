import type { Badge } from "@/lib/progress/compute";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { BadgeCoin } from "./badge-coin";
import { SHIELD_EARNED, SHIELD_LOCKED } from "./badge-shield-svg";
import { T } from "./ui";

export const TILE_W = 109;

/**
 * Figma badge tile: white shield when earned, grey when locked, a 58pt coin, the
 * target in a pill at the foot, the name below and, while locked, a small progress bar.
 */
export function BadgeTile({ badge }: { badge: Badge }) {
  const earned = !!badge.earnedOn;
  const pct = Math.min(1, badge.current / badge.target);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${badge.name}, ${earned ? "earned" : `${badge.current} of ${badge.target}`}`}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        router.push(`/badges/${badge.id}`);
      }}
      style={({ pressed }) => ({ width: TILE_W, alignItems: "center", gap: 9, transform: [{ scale: pressed ? 0.96 : 1 }] })}
    >
      <View style={{ width: TILE_W, height: 122 }}>
        <SvgXml xml={earned ? SHIELD_EARNED : SHIELD_LOCKED} width={TILE_W} height={122} style={{ position: "absolute" }} />
        <View style={{ position: "absolute", top: 18, left: 25.5 }}>
          <BadgeCoin group={badge.group} locked={!earned} size={58} />
        </View>
        <View style={{ position: "absolute", top: 82, alignSelf: "center", backgroundColor: earned ? "#191919" : "#dcdcdc", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
          <T size={12} weight="semibold" tone={earned ? "#ffffff" : "#8a8a8a"}>{badge.target}</T>
        </View>
      </View>
      <T size={11.5} weight="medium" tone={earned ? "#1a1a1a" : "#a0a0a0"} lines={2} style={{ textAlign: "center", lineHeight: 15 }}>{badge.name}</T>
      {!earned ? (
        <View style={{ width: 66, height: 5, borderRadius: 3, backgroundColor: "#e4e4e4", overflow: "hidden" }}>
          <View style={{ width: `${pct * 100}%`, height: 5, borderRadius: 3, backgroundColor: "#c9c9c9" }} />
        </View>
      ) : null}
    </Pressable>
  );
}
