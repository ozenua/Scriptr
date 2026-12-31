import type { BottomTabBarProps } from "expo-router/js-tabs";
import { FileText, Flame, House, Mic, NotebookText, PenLine, Plus, Settings, Users, type LucideIcon } from "lucide-react-native";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { Animated, Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { startNote } from "~/lib/new-note";
import { color } from "~/theme";
import { T } from "./ui";

const ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  index: { icon: House, label: "Home" },
  notes: { icon: NotebookText, label: "My notes" },
  community: { icon: Users, label: "Community" },
  progress: { icon: Flame, label: "Progress" },
  settings: { icon: Settings, label: "Settings" },
};

/** The coral + button. `open` turns the plus into a cross. */
function Fab({ onPress, spin }: { onPress: () => void; spin: Animated.Value }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="New note"
      onPress={onPress}
      style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, overflow: "hidden", transform: [{ scale: pressed ? 0.94 : 1 }] })}
    >
      <LinearGradient colors={[color.coralLight, color.coral]} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "45deg"] }) }] }}>
          <Plus size={26} color="#fff" strokeWidth={2} />
        </Animated.View>
      </LinearGradient>
    </Pressable>
  );
}

const OPTIONS = [
  { label: "Sermon note", icon: FileText, tint: color.coral, run: () => startNote("sermon") },
  { label: "Bible Study", icon: PenLine, tint: "#a347f5", run: () => startNote("study") },
  { label: "Record a sermon", icon: Mic, tint: "#17a2f5", run: () => startNote("sermon", { record: true }) },
] as const;

/** Figma "HOME / FAB popup": the page blurs and three choices rise above the + button. */
function FabMenu({ visible, onClose, bottom }: { visible: boolean; onClose: () => void; bottom: number }) {
  const [mounted, setMounted] = useState(visible);
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) setMounted(true);
    // Spring open; close on a short timer so the invisible layer stops catching taps at once.
    const anim = visible
      ? Animated.spring(t, { toValue: 1, useNativeDriver: true, speed: 22, bounciness: 6 })
      : Animated.timing(t, { toValue: 0, duration: 160, useNativeDriver: true });
    anim.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
  }, [visible, t]);
  if (!mounted) return null;

  const pick = (run: () => void) => {
    Haptics.selectionAsync().catch(() => {});
    onClose();
    run();
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={{ position: "absolute", inset: 0, opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }) }}>
        <BlurView intensity={30} tint="light" style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.55)" }}>
          <Pressable accessibilityLabel="Close menu" style={{ flex: 1 }} onPress={onClose} />
        </BlurView>
      </Animated.View>
      <View pointerEvents="box-none" style={{ position: "absolute", right: 20, bottom: bottom + 56 + 34, alignItems: "flex-end", gap: 12 }}>
        {OPTIONS.map((o, i) => {
          const Icon = o.icon;
          // Lower options land first, so the menu unfolds upward from the button.
          const delay = (OPTIONS.length - 1 - i) * 0.12;
          const p = t.interpolate({ inputRange: [delay, Math.min(1, delay + 0.7)], outputRange: [0, 1], extrapolate: "clamp" });
          return (
            <Animated.View key={o.label} style={{ opacity: p, transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={o.label}
                onPress={() => pick(o.run)}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 16, opacity: pressed ? 0.6 : 1 })}
              >
                <T size={18} weight="medium" tone={color.text}>{o.label}</T>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: o.tint, alignItems: "center", justifyContent: "center" }}>
                  <Icon size={18} color="#fff" strokeWidth={1.8} />
                </View>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
      <View style={{ position: "absolute", right: 20, bottom }}>
        <Fab onPress={onClose} spin={t} />
      </View>
    </Modal>
  );
}

/** Figma bottom bar: a floating white pill of icons, with the coral new-note button beside it. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 12);
  const [menu, setMenu] = useState(false);
  const spin = useRef(new Animated.Value(0)).current;
  return (
    <>
      <View pointerEvents="box-none" style={{ position: "absolute", left: 20, right: 20, bottom, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {/* 272 x 56 pill, white at 80% over a 20pt blur, five 48pt tabs spread across it. */}
        <BlurView intensity={40} tint="light" style={{ width: 272, height: 56, borderRadius: 60, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.8)", paddingHorizontal: 4, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          {state.routes.map((route, i) => {
            const item = ICONS[route.name];
            if (!item) return null;
            const active = state.index === i;
            const Icon = item.icon;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  if (active) return;
                  Haptics.selectionAsync().catch(() => {});
                  navigateToTab(route.key);
                }}
                style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: active ? "#000" : pressed ? "rgba(0,0,0,0.06)" : "transparent" })}
              >
                <Icon size={24} color={active ? color.onInverse : color.ink} strokeWidth={1.5} />
              </Pressable>
            );
          })}
        </BlurView>
        <Fab
          spin={spin}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            setMenu(true);
          }}
        />
      </View>
      <FabMenu visible={menu} onClose={() => setMenu(false)} bottom={bottom} />
    </>
  );
}
