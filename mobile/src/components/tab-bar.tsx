import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Flame, House, NotebookText, Plus, Settings, Users, type LucideIcon } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pickNewNote } from "~/lib/new-note";
import { color } from "~/theme";

const ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  index: { icon: House, label: "Home" },
  notes: { icon: NotebookText, label: "My notes" },
  community: { icon: Users, label: "Community" },
  progress: { icon: Flame, label: "Progress" },
  settings: { icon: Settings, label: "Settings" },
};

/** Figma bottom bar: a floating white pill of icons, with the coral new-note button beside it. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 20, right: 20, bottom: Math.max(insets.bottom, 12), flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <View style={{ flexDirection: "row", backgroundColor: color.surface, borderRadius: 999, padding: 4, gap: 2, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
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
                if (!active) navigateToTab(route.key);
              }}
              style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: active ? color.inverse : "transparent" }}
            >
              <Icon size={22} color={active ? color.onInverse : color.ink} strokeWidth={1.75} />
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New note"
        onPress={pickNewNote}
        style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, backgroundColor: color.coral, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1, shadowColor: color.coral, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 })}
      >
        <Plus size={26} color="#fff" strokeWidth={2.25} />
      </Pressable>
    </View>
  );
}
