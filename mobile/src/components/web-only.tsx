import { ExternalLink } from "lucide-react-native";
import { Linking, Pressable, View } from "react-native";
import { color } from "~/theme";
import { Card, T } from "./ui";

/** Placeholder for screens that aren't in the native app yet; opens the same page on the web. */
export function WebOnly({ title, body, path }: { title: string; body: string; path: string }) {
  return (
    <View style={{ marginTop: 12 }}>
      <T size={28} weight="bold">{title}</T>
      <Card style={{ marginTop: 20, padding: 20, gap: 14 }}>
        <T size={15} tone={color.body} style={{ lineHeight: 22 }}>{body}</T>
        <Pressable
          accessibilityRole="link"
          onPress={() => Linking.openURL(`${process.env.EXPO_PUBLIC_API_URL ?? ""}${path}`)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", backgroundColor: color.inverse, borderRadius: 999, paddingHorizontal: 16, height: 40, opacity: pressed ? 0.7 : 1 })}
        >
          <T size={15} weight="medium" tone={color.onInverse}>Open on the web</T>
          <ExternalLink size={15} color={color.onInverse} />
        </Pressable>
      </Card>
    </View>
  );
}
