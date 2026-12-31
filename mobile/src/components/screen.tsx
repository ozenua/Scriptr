import type { ReactNode } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CloudOff } from "lucide-react-native";
import { useOnline } from "~/lib/net";
import { usePending } from "~/lib/offline-notes";
import { color } from "~/theme";
import { T } from "./ui";

/** Scrolling page with the grey background, safe-area padding and room for the floating tab bar. */
export function Screen({ children, refreshing, onRefresh, tabBar = true, scrollEnabled = true, overlay }: { children: ReactNode; refreshing?: boolean; onRefresh?: () => void; tabBar?: boolean; scrollEnabled?: boolean; overlay?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const online = useOnline();
  const pending = usePending();
  return (
    <View style={{ flex: 1, backgroundColor: color.page }}>
    <ScrollView
      scrollEnabled={scrollEnabled}
      style={{ flex: 1, backgroundColor: color.page }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: insets.bottom + (tabBar ? 110 : 32) }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
    >
      {!online ? (
        <View accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", backgroundColor: color.sunken, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 12 }}>
          <CloudOff size={14} color={color.secondary} />
          <T size={12.5} weight="medium" tone={color.secondary}>
            {pending ? `Offline · ${pending} ${pending === 1 ? "change" : "changes"} will sync` : "Offline · showing what's saved on this phone"}
          </T>
        </View>
      ) : null}
      <View>{children}</View>
    </ScrollView>
      {/* Solid strip behind the status bar, so scrolled content doesn't run under the clock. */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: color.page }} />
      {overlay}
    </View>
  );
}
