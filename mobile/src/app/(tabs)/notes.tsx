import { useLocalSearchParams } from "expo-router";
import { ChevronDown, Search } from "lucide-react-native";
import { Fragment, useState } from "react";
import { Pressable, View } from "react-native";
import { plural } from "@shared/format";
import { NoteRow } from "~/components/note-card";
import { Screen } from "~/components/screen";
import { Segmented } from "~/components/segmented";
import { SeriesList } from "~/components/series-list";
import { Card, CircleButton, Empty, Loading, T } from "~/components/ui";
import { dayLabel, groupByDay, noteCards, seriesList } from "~/lib/notes";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

type Tab = "notes" | "study" | "series";

export default function Notes() {
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.tab === "series" || params.tab === "study" ? params.tab : "notes");
  const [order, setOrder] = useState<"newest" | "oldest">("newest");
  const { data, error, refreshing, refresh } = useLoad(
    async () => (tab === "series" ? { series: await seriesList() } : { notes: await noteCards({ type: tab === "study" ? "study" : undefined, order, limit: 200 }) }),
    [tab, order],
  );
  const notes = data && "notes" in data ? data.notes : null;
  const series = data && "series" in data ? data.series : null;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12, marginBottom: 20 }}>
        <T size={28} weight="bold">My notes</T>
        <CircleButton label="Search"><Search size={20} color={color.ink} /></CircleButton>
      </View>
      <Segmented
        value={tab}
        onChange={setTab}
        items={[{ key: "notes", label: "Notes" }, { key: "study", label: "Studies" }, { key: "series", label: "Series" }]}
      />

      {error ? <View style={{ marginTop: 20 }}><Empty title="Couldn't load" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}

      {notes ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 18 }}>
            <T size={14} tone={color.secondary}>{plural(notes.length, tab === "study" ? "study" : "note", tab === "study" ? "studies" : "notes")}</T>
            <Pressable
              accessibilityRole="button"
              onPress={() => setOrder((o) => (o === "newest" ? "oldest" : "newest"))}
              style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: color.surface, borderRadius: 999, paddingHorizontal: 12, height: 32 }}
            >
              <T size={14} weight="medium">{order === "newest" ? "Newest first" : "Oldest first"}</T>
              <ChevronDown size={14} color={color.secondary} />
            </Pressable>
          </View>
          {!notes.length ? (
            <View style={{ marginTop: 16 }}>
              <Empty title={tab === "study" ? "No studies yet" : "No notes yet"} body="Tap + to start one." />
            </View>
          ) : null}
          {groupByDay(notes).map((g) => (
            <Fragment key={g.day}>
              <T size={14} tone={color.secondary} style={{ marginTop: 20, marginBottom: 10 }}>{dayLabel(g.day)}</T>
              <View style={{ gap: 12 }}>
                {g.items.map((n) => (
                  <Card key={n.id}><NoteRow note={n} /></Card>
                ))}
              </View>
            </Fragment>
          ))}
        </>
      ) : null}

      {series ? <View style={{ marginTop: 20 }}><SeriesList series={series} /></View> : null}
    </Screen>
  );
}
