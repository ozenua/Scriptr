import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { Check, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { noteTitle } from "~/components/note-card";
import { BackButton, Empty, Loading, T } from "~/components/ui";
import { addNotesToSeries, sermonsForSeries } from "~/lib/library";
import { useLoad } from "~/lib/use-load";
import { color, font } from "~/theme";

function shortDate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * "SERIES / add sermons": a full page, since it's a searchable multi-select list. A sermon
 * already in another series is greyed with a Move label, so the consequence shows before the tap.
 */
export default function AddSermons() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { data, error } = useLoad(sermonsForSeries, []);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return (data ?? [])
      .filter((n) => n.series?.id !== id)
      .filter((n) => !query || n.title.toLowerCase().includes(query) || (n.minister_name ?? "").toLowerCase().includes(query));
  }, [data, q, id]);

  const toggle = (noteId: string) => {
    Haptics.selectionAsync().catch(() => {});
    setPicked((p) => (p.includes(noteId) ? p.filter((x) => x !== noteId) : [...p, noteId]));
  };

  const add = async () => {
    if (!picked.length) return;
    setBusy(true);
    try {
      await addNotesToSeries(id, picked);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.back();
    } catch (e) {
      Alert.alert("Couldn't add them", e instanceof Error ? e.message : "Try again.");
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: color.page, paddingTop: insets.top + 12 }}>
      <View style={{ paddingHorizontal: 20, gap: 18 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <BackButton onPress={() => router.back()} />
          <T size={20} weight="semibold" style={{ flex: 1 }}>Add sermons</T>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, height: 48, borderRadius: 16, backgroundColor: color.surface, paddingHorizontal: 14 }}>
          <Search size={18} color={color.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search your sermons"
            placeholderTextColor={color.muted}
            selectionColor={color.coral}
            accessibilityLabel="Search your sermons"
            maxFontSizeMultiplier={1.4}
            style={{ flex: 1, alignSelf: "stretch", fontFamily: font.medium, fontSize: 16, color: color.text, paddingVertical: 0 }}
          />
        </View>
      </View>

      {error ? <View style={{ margin: 20 }}><Empty title="Couldn't load your sermons" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}

      <FlatList
        data={list}
        keyExtractor={(n) => n.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 110, gap: 10 }}
        ListEmptyComponent={data ? <Empty title={q ? "No sermons match" : "Every sermon is already here"} body={q ? undefined : "Write a new sermon note to add more."} /> : undefined}
        renderItem={({ item: n }) => {
          const on = picked.includes(n.id);
          const elsewhere = n.series && n.series.id !== id ? n.series : null;
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggle(n.id)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 20, backgroundColor: color.surface, opacity: pressed ? 0.7 : 1 })}
            >
              <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: on ? 0 : 1.5, borderColor: color.hairline, backgroundColor: on ? color.coral : "transparent", alignItems: "center", justifyContent: "center" }}>
                {on ? <Check size={15} color="#fff" strokeWidth={3} /> : null}
              </View>
              <View style={{ flex: 1, gap: 3, opacity: elsewhere && !on ? 0.55 : 1 }}>
                <T size={16} weight="medium" tone={color.text} lines={1}>{noteTitle({ title: n.title, note_type: "sermon" })}</T>
                <T size={12} tone={color.muted} lines={1}>
                  {[n.minister_name, shortDate(n.note_date), elsewhere ? `In ${elsewhere.title}` : null].filter(Boolean).join(" · ")}
                </T>
              </View>
              {elsewhere ? (
                <View style={{ borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: on ? color.accentSoft : color.sunken }}>
                  <T size={12} weight="medium" tone={on ? color.coral : color.secondary}>Move</T>
                </View>
              ) : null}
            </Pressable>
          );
        }}
      />

      <View style={{ position: "absolute", left: 20, right: 20, bottom: insets.bottom + 16 }}>
        <Pressable
          accessibilityRole="button"
          onPress={add}
          disabled={!picked.length || busy}
          style={({ pressed }) => ({ height: 56, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: picked.length ? color.inverse : color.tray, opacity: pressed ? 0.8 : 1 })}
        >
          {busy ? <ActivityIndicator color={color.onInverse} /> : (
            <T size={17} weight="medium" tone={picked.length ? color.onInverse : color.muted}>
              {picked.length ? `Add ${picked.length} ${picked.length === 1 ? "sermon" : "sermons"}` : "Choose sermons to add"}
            </T>
          )}
        </Pressable>
      </View>
    </View>
  );
}
