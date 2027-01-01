import * as Haptics from "expo-haptics";
import { askAiConsent } from "~/lib/ai-consent";
import { router, useLocalSearchParams } from "expo-router";
import { EllipsisVertical, Equal, Plus, Star } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActionSheetIOS, ActivityIndicator, Alert, Animated, PanResponder, Platform, Pressable, ScrollView, View } from "react-native";
import { plural } from "@shared/format";
import { noteTitle } from "~/components/note-card";
import { Screen } from "~/components/screen";
import { Sheet } from "~/components/sheet";
import { BackButton, Card, CircleButton, Empty, Loading, T } from "~/components/ui";
import {
  dateRange, deleteSeries, getInsight, renameSeries, reorderSeries, seriesDetail, startInsight,
  type Insight, type SeriesNote, type SeriesSummary,
} from "~/lib/library";
import { startNote } from "~/lib/new-note";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

const ROW = 64;

function shortDate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/**
 * Figma "MY NOTES / series detail": note count and date range, the series summary
 * on request, the sermons in preached order with drag handles, and a dashed "add" row.
 */
export default function SeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refreshing, refresh } = useLoad(() => seriesDetail(id), [id]);
  const [title, setTitle] = useState<string | null>(null);
  const [order, setOrder] = useState<SeriesNote[]>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const dragRef = useRef<{ from: number; to: number } | null>(null);
  const dy = useRef(new Animated.Value(0)).current;
  const [insight, setInsight] = useState<Insight | null>(null);
  const [reading, setReading] = useState(false);

  useEffect(() => {
    if (!data) return;
    setTitle(data.series?.title ?? null);
    if (!editing) setOrder(data.notes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // A summary already made is free to read; making one only happens on tap.
  useEffect(() => {
    getInsight("series", id).then((r) => setInsight(r.insight)).catch(() => undefined);
  }, [id]);
  useEffect(() => {
    if (insight?.status !== "running" && insight?.status !== "pending") return;
    const t = setInterval(() => getInsight("series", id).then((r) => setInsight(r.insight)).catch(() => undefined), 3000);
    return () => clearInterval(t);
  }, [insight?.status, id]);

  const summarise = async () => {
    if (insight?.status === "ready") return setReading(true);
    if (insight?.status === "running") return;
    if (order.length < 1) return Alert.alert("Nothing to summarise yet", "Add a sermon to this series first.");
    if (!(await askAiConsent("summary"))) return;
    try {
      const r = await startInsight("series", id);
      setInsight(r.insight);
    } catch (e) {
      Alert.alert("Couldn't summarise", e instanceof Error ? e.message : "Try again.");
    }
  };

  const rename = () =>
    Alert.prompt("Rename series", undefined, async (next) => {
      if (!next?.trim()) return;
      try {
        await renameSeries(id, next);
        setTitle(next.trim());
      } catch (e) {
        Alert.alert("Couldn't rename it", e instanceof Error ? e.message : "Try again.");
      }
    }, "plain-text", title ?? "");

  const remove = () =>
    Alert.alert("Delete this series?", "The sermons stay in My notes. Only the grouping goes.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete series", style: "destructive", onPress: async () => {
        try {
          await deleteSeries(id);
          router.back();
        } catch (e) {
          Alert.alert("Couldn't delete it", e instanceof Error ? e.message : "Try again.");
        }
      } },
    ]);

  const more = () => {
    const actions: [string, () => void][] = [
      ["Rename", rename],
      ...(order.length > 1 ? [["Reorder", () => setEditing(true)] as [string, () => void]] : []),
      [insight?.status === "ready" ? "Read the summary" : "Summarise", summarise],
      ["Delete series", remove],
    ];
    const options = [...actions.map((a) => a[0]), "Cancel"];
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: actions.length, destructiveButtonIndex: actions.length - 1 }, (i) => actions[i]?.[1]());
    } else {
      Alert.alert("Series", undefined, [...actions.map(([text, onPress]) => ({ text, onPress })), { text: "Cancel", style: "cancel" as const }]);
    }
  };

  const done = async () => {
    setSaving(true);
    try {
      await reorderSeries(id, order.map((n) => n.id));
      setEditing(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      Alert.alert("Couldn't save the order", e instanceof Error ? e.message : "Try again.");
    } finally {
      setSaving(false);
    }
  };

  // Responders must survive re-renders mid-drag, so they are made once per row and read state through refs.
  const countRef = useRef(0);
  countRef.current = order.length;
  const responders = useRef<ReturnType<typeof PanResponder.create>[]>([]);
  const finishRef = useRef<() => void>(() => undefined);

  /** Drag a handle: the row follows the finger and the others make room, one row at a time. */
  const responder = (i: number) =>
    (responders.current[i] ??= PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        dragRef.current = { from: i, to: i };
        setDrag(dragRef.current);
        setEditing(true);
        dy.setValue(0);
      },
      onPanResponderMove: (_, g) => {
        dy.setValue(g.dy);
        const to = Math.max(0, Math.min(countRef.current - 1, i + Math.round(g.dy / ROW)));
        if (dragRef.current && to !== dragRef.current.to) {
          Haptics.selectionAsync().catch(() => {});
          dragRef.current = { from: i, to };
          setDrag(dragRef.current);
        }
      },
      onPanResponderRelease: () => finishRef.current(),
      onPanResponderTerminate: () => finishRef.current(),
    }));

  const finishDrag = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d && d.from !== d.to) {
      setOrder((list) => {
        const next = [...list];
        const [moved] = next.splice(d.from, 1);
        next.splice(d.to, 0, moved);
        return next;
      });
    }
    dy.setValue(0);
    setDrag(null);
  };
  finishRef.current = finishDrag;

  const shift = (j: number) => {
    if (!drag || j === drag.from) return 0;
    if (drag.from < drag.to && j > drag.from && j <= drag.to) return -ROW;
    if (drag.from > drag.to && j >= drag.to && j < drag.from) return ROW;
    return 0;
  };

  const summary = insight?.status === "ready" ? (insight.content as SeriesSummary | null) : null;
  const running = insight?.status === "running" || insight?.status === "pending";

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={() => { if (!editing) refresh(); }} scrollEnabled={!drag}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <BackButton onPress={() => router.back()} />
        <View style={{ flex: 1 }} />
        {editing ? (
          <Pressable accessibilityRole="button" onPress={done} disabled={saving} hitSlop={10}>
            {saving ? <ActivityIndicator color={color.coral} /> : <T size={16} weight="semibold" tone={color.coral}>Done</T>}
          </Pressable>
        ) : (
          <CircleButton label="Series actions" onPress={more}><EllipsisVertical size={20} color={color.ink} /></CircleButton>
        )}
      </View>

      {error ? <View style={{ marginTop: 20 }}><Empty title="Couldn't load this series" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}
      {data && !data.series ? <View style={{ marginTop: 20 }}><Empty title="This series is gone" body="It may have been deleted." /></View> : null}

      {data?.series ? (
        <>
          <T size={28} weight="bold" style={{ marginTop: 22 }}>{title}</T>
          <T size={14} tone={color.secondary} style={{ marginTop: 8 }}>
            {order.length ? `${plural(order.length, "note")} · ${dateRange(order.map((n) => n.note_date))}` : "No sermons yet"}
          </T>

          {order.length ? (
            <Pressable
              accessibilityRole="button"
              onPress={summarise}
              disabled={editing}
              style={({ pressed }) => ({ marginTop: 26, opacity: drag || editing ? 0.4 : pressed ? 0.7 : 1 })}
            >
              <View style={{ borderWidth: 1.5, borderStyle: "dashed", borderColor: color.hairline, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 16, gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  {running ? <ActivityIndicator size="small" color={color.coral} /> : <Star size={18} color={color.coral} fill={color.coral} />}
                  <T size={16} weight="medium" tone={color.text} style={{ flex: 1 }}>
                    {running ? "Summarising the series…" : summary ? "Series summary" : insight?.status === "failed" ? "Summary failed. Tap to try again" : "Summarise the whole series"}
                  </T>
                  <T size={13} tone={color.muted}>AI</T>
                </View>
                {summary?.overview?.text ? <T size={14} tone={color.body} lines={3} style={{ lineHeight: 21 }}>{summary.overview.text}</T> : null}
              </View>
            </Pressable>
          ) : null}

          {order.length ? (
            <Card style={{ marginTop: 16, overflow: "visible" }}>
              {order.map((n, j) => {
                const dragging = drag?.from === j;
                return (
                  <Animated.View
                    key={n.id}
                    style={{
                      height: ROW, zIndex: dragging ? 10 : 0, backgroundColor: color.surface,
                      borderTopLeftRadius: j === 0 ? 20 : 0, borderTopRightRadius: j === 0 ? 20 : 0,
                      borderBottomLeftRadius: j === order.length - 1 ? 20 : 0, borderBottomRightRadius: j === order.length - 1 ? 20 : 0,
                      transform: [{ translateY: dragging ? dy : shift(j) }, { scale: dragging ? 1.03 : 1 }],
                      ...(dragging ? { borderRadius: 16, shadowColor: "#000", shadowOpacity: 0.16, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 10 } : null),
                    }}
                  >
                    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", borderTopWidth: j && !dragging ? 1 : 0, borderTopColor: color.hairline, marginHorizontal: 16 }}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={editing}
                        onPress={() => router.push(`/note/${n.id}`)}
                        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 14, height: ROW, opacity: pressed ? 0.6 : 1 })}
                      >
                        <T size={14} tone={color.muted} style={{ width: 14, textAlign: "center" }}>{j + 1}</T>
                        <View style={{ flex: 1, gap: 3 }}>
                          <T size={16} weight="medium" tone={color.text} lines={1}>{noteTitle(n)}</T>
                          <T size={12} tone={color.muted}>{shortDate(n.note_date)}</T>
                        </View>
                      </Pressable>
                      {order.length > 1 ? (
                        <View {...responder(j).panHandlers} accessibilityLabel={`Reorder ${noteTitle(n)}`} hitSlop={8} style={{ width: 40, height: ROW, alignItems: "flex-end", justifyContent: "center" }}>
                          <Equal size={20} color={editing ? color.ink : color.muted} />
                        </View>
                      ) : null}
                    </View>
                  </Animated.View>
                );
              })}
            </Card>
          ) : (
            <View style={{ marginTop: 24, gap: 10 }}>
              <T size={15} tone={color.secondary} style={{ lineHeight: 22 }}>
                This series is empty. Pull in sermons you have already written, or start the first one here.
              </T>
              <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/series/[id]/add", params: { id } })} style={({ pressed }) => ({ height: 52, borderRadius: 16, backgroundColor: color.inverse, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
                <T size={16} weight="medium" tone={color.onInverse}>Add sermons you've written</T>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => startNote("sermon", { seriesId: id })} style={({ pressed }) => ({ height: 52, borderRadius: 16, backgroundColor: color.tray, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
                <T size={16} weight="medium">Start the first sermon</T>
              </Pressable>
            </View>
          )}

          {order.length && !editing ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/series/[id]/add", params: { id } })}
              style={({ pressed }) => ({ marginTop: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 48, opacity: pressed ? 0.5 : 1 })}
            >
              <Plus size={18} color={color.secondary} />
              <T size={15} tone={color.secondary}>Add a sermon to this series</T>
            </Pressable>
          ) : null}
          {editing && !drag ? <T size={13} tone={color.muted} style={{ marginTop: 16, textAlign: "center" }}>Drag the handles into the order they were preached, then tap Done.</T> : null}
        </>
      ) : null}

      <Sheet visible={reading} onClose={() => setReading(false)} title="Series summary" action={{ label: "Done", onPress: () => setReading(false) }}>
        <ScrollView style={{ maxHeight: 520 }}>
          {summary ? (
            <View style={{ gap: 18, paddingBottom: 8 }}>
              <T size={15} tone={color.body} style={{ lineHeight: 23 }}>{summary.overview.text}</T>
              <Section title="Main teachings" items={summary.main_teachings.map((t) => t.text)} />
              <Section title="Recurring themes" items={summary.recurring_themes.map((t) => t.text)} />
              <Section title="Key scriptures" items={summary.key_scriptures.map((k) => `${k.label}: ${k.why}`)} />
              <Section title="Lessons" items={summary.lessons.map((t) => t.text)} />
              <Section title="To reflect on" items={summary.reflection_questions} />
              <T size={12} tone={color.muted}>Written by AI from the notes in this series. Check it against your notes.</T>
            </View>
          ) : null}
        </ScrollView>
      </Sheet>
    </Screen>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <T size={11} weight="semibold" tone={color.muted} style={{ letterSpacing: 0.4 }}>{title.toUpperCase()}</T>
      {items.map((t, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: color.coral, marginTop: 9 }} />
          <T size={15} tone={color.body} style={{ flex: 1, lineHeight: 22 }}>{t}</T>
        </View>
      ))}
    </View>
  );
}
