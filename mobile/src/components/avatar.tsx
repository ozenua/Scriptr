import { useState } from "react";
import { Image, View } from "react-native";
import { T } from "~/components/ui";

/** Profile photo in a circle, or the letters in its place when there's no photo (or it fails to load). */
export function Avatar({ url, letters, size, bg = "#191919", ink = "#ffffff" }: { url?: string | null; letters: string; size: number; bg?: string; ink?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = url && failed !== url;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {show ? (
        <Image source={{ uri: url }} style={{ width: size, height: size }} onError={() => setFailed(url)} accessibilityIgnoresInvertColors />
      ) : (
        <T size={Math.round(size * (letters.length > 1 ? 0.36 : 0.38))} weight="semibold" tone={ink}>{letters}</T>
      )}
    </View>
  );
}
