import { Pressable, View } from "react-native";
import { color } from "~/theme";
import { T } from "./ui";

export function Segmented<K extends string>({ items, value, onChange }: { items: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", height: 46, backgroundColor: color.hairline, borderRadius: 16, padding: 4, gap: 4 }}>
      {items.map((it) => {
        const active = it.key === value;
        return (
          <Pressable
            key={it.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(it.key)}
            style={{ flex: 1, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: active ? color.inverse : "transparent" }}
          >
            <T size={15} weight="medium" tone={active ? color.onInverse : color.ink}>{it.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}
