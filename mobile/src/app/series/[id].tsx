import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { plural } from "@shared/format";
import { NoteRow } from "~/components/note-card";
import { Screen } from "~/components/screen";
import { BackButton, Card, Empty, Loading, T } from "~/components/ui";
import { noteCards } from "~/lib/notes";
import { supabase } from "~/lib/supabase";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

export default function SeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refreshing, refresh } = useLoad(async () => {
    const [{ data: series }, notes] = await Promise.all([
      supabase.from("series").select("id, title, description").eq("id", id).maybeSingle(),
      noteCards({ seriesId: id, order: "oldest" }),
    ]);
    return { series, notes };
  }, [id]);

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <BackButton onPress={() => router.back()} />
      {error ? <View style={{ marginTop: 20 }}><Empty title="Couldn't load this series" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}
      {data ? (
        <>
          <T size={14} tone={color.secondary} style={{ marginTop: 20 }}>My notes / Series</T>
          <T size={26} weight="bold" style={{ marginTop: 6 }}>{data.series?.title ?? "Series"}</T>
          <T size={14} tone={color.secondary} style={{ marginTop: 6 }}>{data.notes.length ? plural(data.notes.length, "note") : "No notes yet"}</T>
          {data.series?.description ? <T size={15} tone={color.body} style={{ marginTop: 12, lineHeight: 22 }}>{data.series.description}</T> : null}
          <View style={{ gap: 12, marginTop: 20 }}>
            {data.notes.length ? data.notes.map((n) => <Card key={n.id}><NoteRow note={n} chips={false} /></Card>) : <Empty title="Nothing in this series yet" body="Add sermons to it from the web for now." />}
          </View>
        </>
      ) : null}
    </Screen>
  );
}
