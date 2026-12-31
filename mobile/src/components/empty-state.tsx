import { LinearGradient } from "expo-linear-gradient";
import { Pressable, View } from "react-native";
import { color } from "~/theme";
import { T } from "./ui";

/** Two blank cards leaning on each other: the Figma empty-state picture. */
function Cards() {
  const card = { position: "absolute" as const, width: 112, height: 132, borderRadius: 18, overflow: "hidden" as const, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } };
  return (
    <View style={{ width: 180, height: 150, alignSelf: "center" }}>
      <View style={[card, { left: 8, top: 12, transform: [{ rotate: "-7deg" }] }]}>
        <LinearGradient colors={["#ffffff", color.page]} style={{ flex: 1 }} />
      </View>
      <View style={[card, { left: 58, top: 4, transform: [{ rotate: "4deg" }] }]}>
        <LinearGradient colors={["#ffffff", color.page]} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/** Figma empty state: picture, title, one or two lines, and a button (dark or soft). */
export function EmptyState({ title, body, action, onAction, tone = "soft", note }: {
  title: string; body: string; action?: string; onAction?: () => void; tone?: "soft" | "dark"; note?: string;
}) {
  const dark = tone === "dark";
  return (
    <View style={{ alignItems: "center", paddingTop: 36, paddingHorizontal: 12 }}>
      <Cards />
      <T size={20} weight="semibold" tone={color.text} style={{ marginTop: 28 }}>{title}</T>
      <T size={15} tone={color.secondary} style={{ textAlign: "center", lineHeight: 23, marginTop: 12 }}>{body}</T>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={({ pressed }) => ({ marginTop: 24, height: 52, paddingHorizontal: 26, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: dark ? color.inverse : color.tray, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}
        >
          <T size={16} weight="medium" tone={dark ? color.onInverse : color.text}>{action}</T>
        </Pressable>
      ) : null}
      {note ? <T size={13} tone={color.muted} style={{ marginTop: 16 }}>{note}</T> : null}
    </View>
  );
}
