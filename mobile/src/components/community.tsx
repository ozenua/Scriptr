import { LinearGradient } from "expo-linear-gradient";
import { X } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import type { PersonProgress } from "@/lib/community/data";
import { avatarColor, initials } from "~/lib/community";
import { color, font, track } from "~/theme";
import { T } from "./ui";

/** Round initial avatar in a stable colour per person (Figma: Avatar). */
export function Avatar({ id, name, size = 40, ring }: { id: string; name: string; size?: number; ring?: string }) {
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(id), alignItems: "center", justifyContent: "center",
        borderWidth: ring ? 2 : 0, borderColor: ring,
      }}
    >
      <T size={Math.round(size * 0.39)} weight="semibold" tone="#fff">{initials(name).slice(0, 1)}</T>
    </View>
  );
}

/** Overlapping 28pt avatars plus a "+N" chip (group card). */
export function AvatarStack({ people, max = 4 }: { people: { id: string; full_name: string }[]; max?: number }) {
  const shown = people.slice(0, max);
  const more = people.length - shown.length;
  return (
    <View style={{ flexDirection: "row" }}>
      {shown.map((p, i) => (
        <View key={p.id} style={{ marginLeft: i ? -8 : 0 }}>
          <Avatar id={p.id} name={p.full_name} size={28} ring="#fff" />
        </View>
      ))}
      {more > 0 ? (
        <View style={{ marginLeft: -8, width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: "#fff", backgroundColor: color.sunken, alignItems: "center", justifyContent: "center" }}>
          <T size={11} weight="semibold" tone={color.secondary}>+{more}</T>
        </View>
      ) : null}
    </View>
  );
}

/** Seven 8pt dots for this week: coral = wrote, light = missed, dashed = still to come. */
export function WeekDots({ p }: { p: PersonProgress | undefined }) {
  const days = p?.progress.week.days ?? [];
  return (
    <View style={{ flexDirection: "row", gap: 5 }} accessibilityLabel={p ? `Wrote on ${p.progress.week.active} of 7 days this week` : "No progress shared"}>
      {days.map((d) => (
        <View
          key={d.date}
          style={{
            width: 8, height: 8, borderRadius: 4,
            backgroundColor: d.active ? color.coral : d.future ? "transparent" : color.hairline,
            borderWidth: d.future ? 1 : 0, borderColor: color.grabber, borderStyle: "dashed",
          }}
        />
      ))}
    </View>
  );
}

/** "14-day streak", "3 this week" or "Resting today" — what a friend can see. */
export function weekCaption(p: PersonProgress | undefined) {
  if (!p) return "Nothing shared yet";
  const s = p.progress.streak;
  if (s.current >= 2) return `${s.current}-day streak`;
  if (s.status !== "done" && p.progress.week.active === 0) return "Resting today";
  if (s.status !== "done") return p.progress.week.active ? `${p.progress.week.active} this week` : "Resting today";
  return p.progress.week.active > 1 ? `${p.progress.week.active} this week` : "Wrote today";
}

/** 8pt progress bar with the coral gradient fill. */
export function Bar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: color.hairline, overflow: "hidden" }}>
      {pct > 0 ? (
        <LinearGradient colors={[color.coralLight, color.coral]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${pct * 100}%`, height: 8, borderRadius: 4 }} />
      ) : null}
    </View>
  );
}

/** Sheet header from the Community designs: bold 21pt title and a grey round close button. */
export function SheetHead({ title, onClose, left, sub }: { title: string; onClose: () => void; left?: ReactNode; sub?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        <T size={left ? 19 : 21} weight="bold" lines={1}>{title}</T>
        {sub ? <T size={12} tone="#808080" lines={1}>{sub}</T> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={8} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: color.sunken, alignItems: "center", justifyContent: "center" }}>
        <X size={16} color={color.icon} />
      </Pressable>
    </View>
  );
}

/** Labelled 58pt field; dark outline while focused, like the design's active state. */
export function Field({ label, style, ...p }: TextInputProps & { label?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 8 }, style]}>
      {label ? <T size={12} weight="medium" tone={color.secondary}>{label}</T> : null}
      <TextInput
        placeholderTextColor={color.muted}
        {...p}
        style={{
          minHeight: 58, borderRadius: 16, backgroundColor: color.field, paddingHorizontal: 16, paddingVertical: 16,
          fontFamily: font.regular, fontSize: 15, letterSpacing: track(15), color: color.ink,
        }}
      />
    </View>
  );
}

/** Black 62pt sheet button. */
export function SheetButton({ label, onPress, busy, disabled, tone = "dark" }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; tone?: "dark" | "light" | "danger" }) {
  const bg = tone === "dark" ? color.inverse : tone === "danger" ? "#fdecea" : color.sunken;
  const fg = tone === "dark" ? "#fff" : tone === "danger" ? color.danger : color.inverse;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({ height: 62, borderRadius: 16, backgroundColor: bg, alignItems: "center", justifyContent: "center", opacity: pressed || disabled || busy ? 0.6 : 1 })}
    >
      <T size={16} weight="semibold" tone={fg}>{busy ? "One moment…" : label}</T>
    </Pressable>
  );
}

/** Dashed full-width button ("New group", "Add friends"). */
export function DashedButton({ label, icon, onPress }: { label: string; icon: ReactNode; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", paddingVertical: 20, borderRadius: 24, borderWidth: 1.5, borderStyle: "dashed", borderColor: color.grabber, opacity: pressed ? 0.6 : 1 })}
    >
      {icon}
      <T size={15} weight="medium" tone={color.secondary}>{label}</T>
    </Pressable>
  );
}

/** Pill chip used for presets (selected = black). */
export function ChoiceChip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={{ paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, backgroundColor: selected ? color.inverse : color.field }}>
      <T size={14} weight="medium" tone={selected ? "#fff" : color.secondary}>{label}</T>
    </Pressable>
  );
}

export function ErrorLine({ text }: { text: string | null }) {
  return text ? <T size={13} tone={color.danger}>{text}</T> : null;
}
