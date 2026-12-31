import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { RotateCcw } from "lucide-react-native";
import { Fragment, useState } from "react";
import { ActivityIndicator, Alert, LayoutAnimation, Pressable, View } from "react-native";
import { noteTitle } from "~/components/note-card";
import { Screen } from "~/components/screen";
import { BackButton, Card, Divider, Empty, Loading, T } from "~/components/ui";
import { daysLeft, emptyTrash, restoreNote, trashList, type TrashedNote } from "~/lib/library";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

function ago(days: number) {
  return days <= 0 ? "Deleted today" : days === 1 ? "Deleted yesterday" : `Deleted ${days} days ago`;
}

/** Figma "MY NOTES / trash": 30 days, days left on every row (red in the last week), one-tap Restore. */
export default function Trash() {
  const { data, error, refreshing, refresh } = useLoad(trashList);
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const notes = (data ?? []).filter((n) => !gone.has(n.id));

  const restore = async (n: TrashedNote) => {
    setBusy(n.id);
    try {
      await restoreNote(n.id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setGone((g) => new Set(g).add(n.id));
    } catch (e) {
      Alert.alert("Couldn't restore it", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(null);
    }
  };

  const empty = () =>
    Alert.alert(
      `Delete ${notes.length === 1 ? "this note" : `all ${notes.length} notes`} for good?`,
      "This can't be undone. Your streak and badges keep what they earned.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Empty trash", style: "destructive", onPress: async () => {
            try {
              await emptyTrash();
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setGone(new Set(notes.map((n) => n.id)));
            } catch (e) {
              Alert.alert("Couldn't empty the trash", e instanceof Error ? e.message : "Try again.");
            }
          },
        },
      ],
    );

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <BackButton onPress={() => router.back()} />
        <T size={14} tone={color.secondary} style={{ flex: 1 }}>My notes  /  Trash</T>
        {notes.length ? (
          <Pressable accessibilityRole="button" onPress={empty} hitSlop={10}>
            <T size={16} weight="medium" tone={color.danger}>Empty</T>
          </Pressable>
        ) : null}
      </View>
      <T size={28} weight="bold" style={{ marginTop: 22 }}>Trash</T>
      <T size={15} tone={color.secondary} style={{ marginTop: 8, lineHeight: 22 }}>
        Notes here are deleted for good after 30 days. Your streak and badges keep what they earned.
      </T>

      {error ? <View style={{ marginTop: 20 }}><Empty title="Couldn't load the trash" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}
      {data && !notes.length ? <View style={{ marginTop: 24 }}><Empty title="Trash is empty" body="Notes you move to the trash wait here for 30 days." /></View> : null}

      {notes.length ? (
        <Card style={{ marginTop: 24 }}>
          {notes.map((n, i) => {
            const { age, left } = daysLeft(n.deleted_at);
            const soon = left <= 7;
            return (
              <Fragment key={n.id}>
                {i ? <Divider /> : null}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 }}>
                  <View style={{ flex: 1, gap: 6 }}>
                    <T size={16} weight="medium" tone={color.text} lines={1}>{noteTitle(n)}</T>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <T size={12} tone={color.muted}>{ago(age)}</T>
                      <View style={{ borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: soon ? "#fde8e8" : color.sunken }}>
                        <T size={11} weight="medium" tone={soon ? color.danger : color.secondary}>{left === 1 ? "1 day left" : `${left} days left`}</T>
                      </View>
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Restore ${noteTitle(n)}`}
                    disabled={busy === n.id}
                    onPress={() => restore(n)}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: color.tray, opacity: pressed ? 0.6 : 1 })}
                  >
                    {busy === n.id ? <ActivityIndicator size="small" color={color.ink} /> : <RotateCcw size={15} color={color.ink} />}
                    <T size={14} weight="medium">Restore</T>
                  </Pressable>
                </View>
              </Fragment>
            );
          })}
        </Card>
      ) : null}
    </Screen>
  );
}
