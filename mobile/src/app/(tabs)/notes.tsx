import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { Check, ChevronDown, ChevronRight, ExternalLink, Layers, Plus, Search, Trash2 } from "lucide-react-native";
import { Fragment, useEffect, useRef, useState } from "react";
import { Alert, Animated, Dimensions, LayoutAnimation, Modal, Pressable, View } from "react-native";
import { plural } from "@shared/format";
import { EmptyState } from "~/components/empty-state";
import { NoteRow } from "~/components/note-card";
import { Screen } from "~/components/screen";
import { Segmented } from "~/components/segmented";
import { AddToSeriesSheet, NewSeriesSheet } from "~/components/series-sheets";
import { Caption, MenuRow, MenuSep, Popover, type Anchor } from "~/components/sheet";
import { Card, CircleButton, Divider, Empty, Loading, T } from "~/components/ui";
import { dayLabel, groupByDay, noteCards, seriesList, type NoteCard, type NoteOrder } from "~/lib/notes";
import { trashNoteAnywhere } from "~/lib/offline-notes";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

type Tab = "notes" | "study" | "series";
type Show = "all" | "sermon" | "study";
type Measurable = { measureInWindow(cb: (x: number, y: number, w: number, h: number) => void): void };

const SORTS: { key: NoteOrder; label: string }[] = [
  { key: "newest", label: "Newest first" },
  { key: "oldest", label: "Oldest first" },
  { key: "title", label: "Title A–Z" },
];
const SHOWS: { key: Show; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "sermon", label: "Sermons only" },
  { key: "study", label: "Studies only" },
];

/** The filter trigger: a white pill that turns dark while its menu is open. */
function Trigger({ label, open, onPress, innerRef }: { label: string; open: boolean; onPress: () => void; innerRef: React.RefObject<unknown> }) {
  return (
    <Pressable
      ref={innerRef as never}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: open ? color.inverse : color.surface, borderRadius: 999, paddingHorizontal: 12, height: 32, opacity: pressed ? 0.75 : 1 })}
    >
      <T size={14} weight="medium" tone={open ? color.onInverse : color.ink}>{label}</T>
      <ChevronDown size={14} color={open ? color.onInverse : color.secondary} style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }} />
    </Pressable>
  );
}

function Option({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return <MenuRow label={label} tone={on ? color.coral : color.text} weight={on ? "medium" : "regular"} right={on ? <Check size={16} color={color.coral} /> : null} onPress={onPress} />;
}

export default function Notes() {
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.tab === "series" || params.tab === "study" ? params.tab : "notes");
  useEffect(() => {
    if (params.tab === "series" || params.tab === "study" || params.tab === "notes") setTab(params.tab);
  }, [params.tab]);
  const [order, setOrder] = useState<NoteOrder>("newest");
  const [show, setShow] = useState<Show>("all");
  const [seriesOrder, setSeriesOrder] = useState<"recent" | "title">("recent");
  const [menu, setMenu] = useState<Anchor | null>(null);
  const [lifted, setLifted] = useState<{ note: NoteCard; at: Anchor } | null>(null);
  const [toSeries, setToSeries] = useState<NoteCard | null>(null);
  const [newSeries, setNewSeries] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const trigger = useRef<unknown>(null);
  const cards = useRef(new Map<string, unknown>());

  const type = tab === "study" ? "study" : tab === "notes" && show !== "all" ? show : undefined;
  const { data, error, refreshing, refresh } = useLoad(
    async () => (tab === "series" ? { series: await seriesList() } : { notes: await noteCards({ type, order, limit: 200 }) }),
    [tab, order, type],
  );
  // Trashed rows hide at once; a fresh load already leaves them out, so the set starts over (a restored note comes back).
  useEffect(() => setHidden(new Set()), [data]);
  const notes = data && "notes" in data && data.notes ? data.notes.filter((n) => !hidden.has(n.id)) : null;
  const series = data && "series" in data && data.series
    ? [...data.series].sort((a, b) => (seriesOrder === "title" ? a.title.localeCompare(b.title) : 0))
    : null;

  const openMenu = () => {
    (trigger.current as Measurable | null)?.measureInWindow((x, y, w, h) => setMenu({ x: x + w - 200, y, width: w, height: h }));
  };
  const choose = (fn: () => void) => {
    Haptics.selectionAsync().catch(() => {});
    fn();
    setMenu(null);
  };

  const lift = (n: NoteCard) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    (cards.current.get(n.id) as Measurable | undefined)?.measureInWindow((x, y, width, height) => setLifted({ note: n, at: { x, y, width, height } }));
  };

  const trash = (n: NoteCard) =>
    Alert.alert("Move this note to the trash?", "You can restore it from the trash for 30 days.", [
      { text: "Cancel", style: "cancel" },
      { text: "Move to trash", style: "destructive", onPress: async () => {
        try {
          await trashNoteAnywhere(n.id);
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setHidden((h) => new Set(h).add(n.id));
        } catch (e) {
          Alert.alert("Couldn't move it", e instanceof Error ? e.message : "Try again.");
        }
      } },
    ]);

  const label = SORTS.find((s) => s.key === order)?.label ?? "Newest first";
  const noun = tab === "study" || show === "study" ? ["study", "studies"] : show === "sermon" ? ["sermon", "sermons"] : ["note", "notes"];

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      overlay={
        <Popover anchor={menu} onClose={() => setMenu(null)} width={200}>
          <Caption style={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: 2 }}>SORT</Caption>
          {tab === "series" ? (
            <>
              <Option label="Recent" on={seriesOrder === "recent"} onPress={() => choose(() => setSeriesOrder("recent"))} />
              <Option label="Title A–Z" on={seriesOrder === "title"} onPress={() => choose(() => setSeriesOrder("title"))} />
            </>
          ) : (
            SORTS.map((s) => <Option key={s.key} label={s.label} on={order === s.key} onPress={() => choose(() => setOrder(s.key))} />)
          )}
          {tab === "notes" ? (
            <>
              <MenuSep />
              <Caption style={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: 2 }}>SHOW</Caption>
              {SHOWS.map((s) => <Option key={s.key} label={s.label} on={show === s.key} onPress={() => choose(() => setShow(s.key))} />)}
            </>
          ) : null}
        </Popover>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12, marginBottom: 20 }}>
        <T size={28} weight="bold">My notes</T>
        <CircleButton label="Search" onPress={() => router.push("/search")}><Search size={20} color={color.ink} /></CircleButton>
      </View>
      <Segmented
        value={tab}
        onChange={(k) => {
          Haptics.selectionAsync().catch(() => {});
          setMenu(null);
          setTab(k);
        }}
        items={[{ key: "notes", label: "Notes" }, { key: "study", label: "Studies" }, { key: "series", label: "Series" }]}
      />

      {error ? <View style={{ marginTop: 20 }}><Empty title="Couldn't load" body={error} /></View> : null}
      {!data && !error ? <Loading /> : null}

      {notes ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 18 }}>
            <T size={14} tone={color.secondary}>{plural(notes.length, noun[0], noun[1])}</T>
            <Trigger label={show !== "all" && tab === "notes" ? `${label} · ${show === "sermon" ? "Sermons" : "Studies"}` : label} open={!!menu} onPress={() => (menu ? setMenu(null) : openMenu())} innerRef={trigger} />
          </View>
          {!notes.length ? (
            <EmptyState
              title={tab === "study" || show === "study" ? "No studies yet" : show === "sermon" ? "No sermons yet" : "Nothing written yet"}
              body={tab === "study" || show === "study" ? "Pick a passage and write what you see in it." : "Start writing the moment the message begins. Speaker and series can wait."}
            />
          ) : null}
          {(order === "title" ? [{ day: "", items: notes }] : groupByDay(notes)).map((g) => (
            <Fragment key={g.day || "all"}>
              {g.day ? <T size={14} tone={color.secondary} style={{ marginTop: 20, marginBottom: 10 }}>{dayLabel(g.day)}</T> : <View style={{ height: 16 }} />}
              <View style={{ gap: 12 }}>
                {g.items.map((n) => (
                  <View key={n.id} ref={(r) => { if (r) cards.current.set(n.id, r); else cards.current.delete(n.id); }} collapsable={false} style={{ opacity: lifted?.note.id === n.id ? 0 : 1 }}>
                    <Card><NoteRow note={n} onLongPress={() => lift(n)} /></Card>
                  </View>
                ))}
              </View>
            </Fragment>
          ))}
          {notes.length ? (
            <Pressable accessibilityRole="button" onPress={() => router.push("/trash")} style={({ pressed }) => ({ marginTop: 24, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 44, opacity: pressed ? 0.5 : 1 })}>
              <Trash2 size={15} color={color.muted} />
              <T size={14} tone={color.muted}>Trash</T>
            </Pressable>
          ) : null}
        </>
      ) : null}

      {series ? (
        series.length ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 18, marginBottom: 14 }}>
              <T size={14} tone={color.secondary}>{plural(series.length, "series", "series")}</T>
              <Trigger label={seriesOrder === "recent" ? "Recent" : "Title A–Z"} open={!!menu} onPress={() => (menu ? setMenu(null) : openMenu())} innerRef={trigger} />
            </View>
            <Card>
              {series.map((s, i) => (
                <Fragment key={s.id}>
                  {i ? <Divider /> : null}
                  <Pressable onPress={() => router.push(`/series/${s.id}`)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", padding: 18, gap: 12, backgroundColor: pressed ? color.sunken : color.surface })}>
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
            <Pressable accessibilityRole="button" onPress={() => setNewSeries(true)} style={({ pressed }) => ({ marginTop: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 48, opacity: pressed ? 0.5 : 1 })}>
              <Plus size={18} color={color.secondary} />
              <T size={15} tone={color.secondary}>Add a new series</T>
            </Pressable>
          </>
        ) : (
          <>
            <T size={14} tone={color.secondary} style={{ marginTop: 18 }}>No series yet</T>
            <EmptyState
              title="No series yet"
              body="A series keeps sermons from one event or teaching run together, in the order they were preached."
              action="Create a series"
              tone="dark"
              onAction={() => setNewSeries(true)}
              note="Or add one from any sermon note."
            />
          </>
        )
      ) : null}

      <LiftedNote
        lifted={lifted}
        onClose={() => setLifted(null)}
        onOpen={(n) => router.push(`/note/${n.id}`)}
        onSeries={(n) => setToSeries(n)}
        onTrash={(n) => trash(n)}
      />
      <AddToSeriesSheet note={toSeries} onClose={() => setToSeries(null)} onDone={() => refresh()} />
      <NewSeriesSheet visible={newSeries} onClose={() => setNewSeries(false)} onCreated={(s) => router.push(`/series/${s.id}`)} />
    </Screen>
  );
}

/**
 * Long press: the card lifts above a scrim so you can see what you picked, with
 * Open, Add to a series and Move to trash beside it.
 */
function LiftedNote({ lifted, onClose, onOpen, onSeries, onTrash }: {
  lifted: { note: NoteCard; at: Anchor } | null; onClose: () => void;
  onOpen: (n: NoteCard) => void; onSeries: (n: NoteCard) => void; onTrash: (n: NoteCard) => void;
}) {
  const t = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(lifted);
  useEffect(() => {
    if (lifted) setShown(lifted);
    // Spring open; close on a short timer so the invisible layer stops catching taps at once.
    const anim = lifted
      ? Animated.spring(t, { toValue: 1, useNativeDriver: true, speed: 24, bounciness: 5 })
      : Animated.timing(t, { toValue: 0, duration: 160, useNativeDriver: true });
    anim.start(({ finished }) => {
      if (finished && !lifted) setShown(null);
    });
  }, [lifted, t]);
  if (!shown) return null;

  const { note, at } = shown;
  const screen = Dimensions.get("window").height;
  const MENU = 150;
  const below = at.y + at.height + 12 + MENU < screen - 110;
  const act = (fn: (n: NoteCard) => void) => {
    onClose();
    setTimeout(() => fn(note), 220);
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.28)", opacity: t }}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute", left: at.x, top: at.y, width: at.width,
          shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 20, shadowOffset: { width: 0, height: 12 },
          transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) }],
        }}
      >
        <Card><NoteRow note={note} /></Card>
      </Animated.View>
      <Animated.View
        style={{
          position: "absolute", left: at.x, width: 200, ...(below ? { top: at.y + at.height + 12 } : { top: at.y - 12 - MENU }),
          backgroundColor: color.surface, borderRadius: 20, paddingVertical: 6, overflow: "hidden",
          opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [below ? -8 : 8, 0] }) }, { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
        }}
      >
        <MenuRow label="Open" icon={<ExternalLink size={17} color={color.ink} />} onPress={() => act(onOpen)} />
        {note.note_type === "sermon" ? <MenuRow label={note.series ? "Change series" : "Add to a series"} icon={<Layers size={17} color={color.ink} />} onPress={() => act(onSeries)} /> : null}
        <MenuSep />
        <MenuRow label="Move to trash" tone={color.danger} icon={<Trash2 size={17} color={color.danger} />} onPress={() => act(onTrash)} />
      </Animated.View>
    </Modal>
  );
}
