import { router } from "expo-router";
import { ChevronRight, Layers } from "lucide-react-native";
import { Fragment } from "react";
import { Pressable, View } from "react-native";
import type { SeriesCard } from "~/lib/notes";
import { color } from "~/theme";
import { Card, Divider, Empty, T } from "./ui";

export function SeriesList({ series }: { series: SeriesCard[] }) {
  if (!series.length) return <Empty title="No series yet" body="Group related sermons into a series from a sermon note on the web." />;
  return (
    <Card>
      {series.map((s, i) => (
        <Fragment key={s.id}>
          {i ? <Divider /> : null}
          <Pressable onPress={() => router.push(`/series/${s.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", padding: 18, gap: 12, backgroundColor: pressed ? color.sunken : color.surface })}>
            <View style={{ flex: 1, gap: 6 }}>
              <T size={16} weight="medium" lines={1}>{s.title}</T>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Layers size={14} color={color.coral} />
                <T size={14} tone={color.secondary}>{s.count} {s.count === 1 ? "Note" : "Notes"}</T>
              </View>
            </View>
            <ChevronRight size={18} color={color.faint} />
          </Pressable>
        </Fragment>
      ))}
    </Card>
  );
}
