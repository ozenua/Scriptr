import type { ReactNode } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color } from "~/theme";

/** Scrolling page with the grey background, safe-area padding and room for the floating tab bar. */
export function Screen({ children, refreshing, onRefresh, tabBar = true, scrollEnabled = true, overlay }: { children: ReactNode; refreshing?: boolean; onRefresh?: () => void; tabBar?: boolean; scrollEnabled?: boolean; overlay?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.page }}>
    <ScrollView
      scrollEnabled={scrollEnabled}
      style={{ flex: 1, backgroundColor: color.page }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: insets.bottom + (tabBar ? 110 : 32) }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
    >
      <View>{children}</View>
    </ScrollView>
      {/* Solid strip behind the status bar, so scrolled content doesn't run under the clock. */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: color.page }} />
      {overlay}
    </View>
  );
}
