import type { BadgeGroup } from "@/lib/progress/compute";
import { Activity, Flame, PenTool, Sun, type LucideIcon } from "lucide-react-native";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

/** Coin colours per badge group, the same as the web (globals.css --coin-*). */
export const GROUP: Record<BadgeGroup, { tint: string; ink: string; soft: string; label: string; glyph: LucideIcon }> = {
  "showing-up": { tint: "#ffd9c9", ink: "#c4421d", soft: "#fff1ec", label: "Showing up", glyph: Flame },
  consistency: { tint: "#ffe9cc", ink: "#b07d1f", soft: "#fff6e8", label: "Consistency", glyph: Activity },
  writing: { tint: "#e8d9ff", ink: "#6f2fb8", soft: "#f5efff", label: "Writing", glyph: PenTool },
  scripture: { tint: "#cfe9ff", ink: "#1763a8", soft: "#ecf6ff", label: "Scripture", glyph: Sun },
};
const LOCKED = { tint: "#e2e2e2", ink: "#a3a3a3" };

/** The badge coin: tinted disc, inner ring, two "open book" curves and the group glyph. */
export function BadgeCoin({ group, locked, size = 58 }: { group: BadgeGroup; locked?: boolean; size?: number }) {
  const g = GROUP[group];
  const { tint, ink } = locked ? LOCKED : g;
  const Glyph = g.glyph;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg viewBox="0 0 58 58" width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx="29" cy="29" r="27.4" fill={tint} stroke={ink} strokeWidth="2.2" />
        <Circle cx="29" cy="29" r="22" fill="none" stroke={ink} strokeOpacity="0.45" strokeWidth="1" />
        <Path d="M15 37.5c4.6-2.6 9.4-2.6 14 0 4.6-2.6 9.4-2.6 14 0" fill="none" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
        <Path d="M17 42c4-2 8-2 12 0 4-2 8-2 12 0" fill="none" stroke={ink} strokeOpacity="0.7" strokeWidth="1.3" strokeLinecap="round" />
      </Svg>
      <Glyph color={ink} size={size * 0.34} strokeWidth={2.2} style={{ marginTop: -size * 0.2 }} />
    </View>
  );
}
