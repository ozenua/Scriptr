import { ChevronRight } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Dimensions, KeyboardAvoidingView, Modal, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T } from "~/components/ui";
import { color } from "~/theme";

/**
 * Figma bottom sheet: white, 32pt top corners, a grabber, then a header with a
 * title and an optional action (Done / Skip). Slides up over a dim scrim.
 */
export function Sheet({ visible, onClose, title, action, left, children, gap = 18 }: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  action?: { label: string; onPress: () => void; tone?: "coral" | "grey" };
  left?: ReactNode;
  children: ReactNode;
  gap?: number;
}) {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const y = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (visible) setMounted(true);
    // Only unmount if the close ran to the end: reopened mid-close, the stopped animation still calls back.
    Animated.timing(y, { toValue: visible ? 0 : 1, duration: visible ? 260 : 200, useNativeDriver: true }).start(({ finished }) => {
      if (!visible && finished) setMounted(false);
    });
  }, [visible, y]);

  if (!mounted) return null;
  const h = Dimensions.get("window").height;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={{ position: "absolute", inset: 0, backgroundColor: color.scrim, opacity: y.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: "flex-end" }} pointerEvents="box-none">
        <Animated.View
          style={{
            backgroundColor: color.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 12, paddingHorizontal: 20,
            paddingBottom: insets.bottom + 16, gap, maxHeight: h - insets.top - 40,
            transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, h] }) }],
          }}
        >
          <View style={{ alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: color.grabber }} />
          {title || left ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              {left}
              <T size={20} weight="semibold" style={{ flex: 1 }} lines={1}>{title}</T>
              {action ? (
                <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={10}>
                  <T size={16} weight="medium" tone={action.tone === "grey" ? color.grey : color.coral}>{action.label}</T>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Round 36pt icon bubble used at the start of sheet rows. */
export function Bubble({ children, tone = "field", size = 36 }: { children: ReactNode; tone?: "field" | "coral"; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: tone === "coral" ? color.accentSoft : color.field }}>
      {children}
    </View>
  );
}

/** A row in a sheet: icon, label, optional subtitle or value, and a chevron when it opens something. */
export function SheetRow({ icon, label, sub, value, placeholder, onPress, height = 58, tone, chevron = true, gap = 12, right }: {
  icon?: ReactNode; label: string; sub?: string | null; value?: string | null; placeholder?: string; onPress?: () => void;
  height?: number; tone?: string; chevron?: boolean; gap?: number; right?: ReactNode;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ height, flexDirection: "row", alignItems: "center", gap, opacity: pressed ? 0.6 : 1 })}>
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <T size={16} weight="medium" tone={tone ?? color.text} lines={1}>{label}</T>
        {sub ? <T size={13} tone={color.muted} lines={1}>{sub}</T> : null}
      </View>
      {value !== undefined ? <T size={15} tone={value ? color.grey : color.muted} lines={1} style={{ maxWidth: 190 }}>{value || placeholder || "Add"}</T> : null}
      {right}
      {value !== undefined && chevron ? <ChevronRight size={16} color={color.muted} /> : null}
    </Pressable>
  );
}

export function Caption({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <T size={11} weight="semibold" tone={color.muted} style={{ lineHeight: 15 }}>{children}</T>
    </View>
  );
}

export interface Anchor { x: number; y: number; width: number; height: number }

/**
 * Figma dropdown menu (white, 20pt corners, soft shadow) shown under a chip.
 * It's drawn in the screen rather than a modal, so a text field in the chip or
 * the menu keeps the keyboard.
 */
export function Popover({ anchor, onClose, width, children }: { anchor: Anchor | null; onClose: () => void; width: number; children: ReactNode }) {
  if (!anchor) return null;
  const screen = Dimensions.get("window").width;
  const left = Math.min(Math.max(anchor.x, 20), screen - 20 - width);
  return (
    <View style={{ position: "absolute", inset: 0, zIndex: 50 }} pointerEvents="box-none">
      <Pressable accessibilityLabel="Close menu" style={{ position: "absolute", inset: 0 }} onPress={onClose} />
      <View
        style={{
          position: "absolute", top: anchor.y + anchor.height + 8, left, width, backgroundColor: color.surface, borderRadius: 20, paddingVertical: 6, gap: 2,
          shadowColor: "#000", shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 12,
        }}
      >
        {children}
      </View>
    </View>
  );
}

export function MenuRow({ label, icon, right, onPress, tone = color.text, weight = "regular" }: {
  label: string; icon?: ReactNode; right?: ReactNode; onPress?: () => void; tone?: string; weight?: "regular" | "medium";
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ height: 44, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: pressed ? color.field : "transparent" })}>
      {icon}
      <T size={15} weight={weight} tone={tone} lines={1} style={{ flex: 1 }}>{label}</T>
      {right}
    </Pressable>
  );
}

export function MenuSep() {
  return <View style={{ height: 1, backgroundColor: color.sep }} />;
}
