import { ChevronLeft } from "lucide-react-native";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View, type PressableProps, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { color, font, radius, track } from "~/theme";

type Weight = keyof typeof font;

export function T({ size = 15, weight = "regular", tone = color.ink, style, children, lines }: {
  size?: number; weight?: Weight; tone?: string; style?: StyleProp<TextStyle>; children: ReactNode; lines?: number;
}) {
  return (
    <Text numberOfLines={lines} style={[{ fontFamily: font[weight], fontSize: size, color: tone, letterSpacing: track(size) }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ backgroundColor: color.surface, borderRadius: radius.card, overflow: "hidden" }, style]}>{children}</View>;
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: color.hairline, marginHorizontal: 18 }} />;
}

export function Chip({ label, tone = "plain" }: { label: string; tone?: "plain" | "accent" | "dark" }) {
  const bg = tone === "accent" ? color.accentSoft : tone === "dark" ? color.inverse : color.sunken;
  const fg = tone === "accent" ? color.coral : tone === "dark" ? color.onInverse : color.secondary;
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.chip, paddingHorizontal: 10, paddingVertical: 5 }}>
      <T size={12} weight="medium" tone={fg} lines={1}>{label}</T>
    </View>
  );
}

/** Round 44pt button: white on the grey page, used for search, back and menu. */
export function CircleButton({ children, label, onPress, tone = "surface" }: { children: ReactNode; label: string; onPress?: () => void; tone?: "surface" | "hairline" | "sunken" | "field" }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: tone === "surface" ? color.surface : tone === "sunken" ? color.sunken : tone === "field" ? color.field : color.hairline, opacity: pressed ? 0.6 : 1 })}
    >
      {children}
    </Pressable>
  );
}

export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <CircleButton label="Back" onPress={onPress} tone="sunken">
      <ChevronLeft size={22} color={color.ink} />
    </CircleButton>
  );
}

export function PrimaryButton({ label, busy, ...p }: PressableProps & { label: string; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...p}
      style={({ pressed }) => ({ height: 64, borderRadius: radius.field, backgroundColor: color.inverse, alignItems: "center", justifyContent: "center", opacity: pressed || p.disabled ? 0.7 : 1 })}
    >
      {busy ? <ActivityIndicator color={color.onInverse} /> : <T size={18} weight="medium" tone={color.onInverse}>{label}</T>}
    </Pressable>
  );
}

export function Pill({ label, onPress, right }: { label: string; onPress?: () => void; right?: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "center", backgroundColor: color.hairline, borderRadius: 999, paddingHorizontal: 14, height: 36, opacity: pressed ? 0.6 : 1 })}>
      <T size={15} weight="medium">{label}</T>
      {right}
    </Pressable>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 28, marginBottom: 12 }}>
      <T size={20} weight="semibold">{title}</T>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <T size={14} tone={color.secondary}>{action} ›</T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <Card style={{ padding: 24, alignItems: "center", gap: 6 }}>
      <T size={16} weight="semibold">{title}</T>
      {body ? <T size={14} tone={color.secondary} style={{ textAlign: "center" }}>{body}</T> : null}
    </Card>
  );
}

export function Loading() {
  return <ActivityIndicator style={{ marginTop: 48 }} color={color.secondary} />;
}
