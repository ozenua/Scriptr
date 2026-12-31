import { Check, Layers, Plus } from "lucide-react-native";
import { Fragment, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { plural } from "@shared/format";
import { seriesList, type SeriesCard } from "~/lib/notes";
import { createSeries, setNoteSeries } from "~/lib/sermon";
import { color, font } from "~/theme";
import { Caption, Sheet } from "./sheet";
import { T } from "./ui";

function NameField({ value, onChange, onSubmit, autoFocus = true }: { value: string; onChange: (v: string) => void; onSubmit: () => void; autoFocus?: boolean }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      onSubmitEditing={onSubmit}
      autoFocus={autoFocus}
      placeholder="Freedom Conference 2026"
      placeholderTextColor={color.muted}
      returnKeyType="done"
      selectionColor={color.coral}
      accessibilityLabel="Series name"
      style={{ height: 54, borderRadius: 16, backgroundColor: color.field, paddingHorizontal: 16, fontFamily: font.medium, fontSize: 16, color: color.text }}
    />
  );
}

/**
 * "New series": only a name. A series can run across several ministers, so there is no
 * speaker at this level; each sermon keeps its own.
 */
export function NewSeriesSheet({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: (s: { id: string; title: string }) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) setName("");
  }, [visible]);
  const create = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const s = await createSeries(name);
      onClose();
      onCreated(s);
    } catch (e) {
      Alert.alert("Couldn't create the series", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="New series" action={{ label: busy ? "Creating…" : "Create", onPress: create, tone: name.trim() ? "coral" : "grey" }}>
      <T size={14} tone={color.secondary} style={{ lineHeight: 21 }}>
        A series keeps sermons from one event or teaching run together, in the order they were preached.
      </T>
      <NameField value={name} onChange={setName} onSubmit={create} />
    </Sheet>
  );
}

/** "NOTE / add to a series", from a note's long-press menu. */
export function AddToSeriesSheet({ note, onClose, onDone }: {
  note: { id: string; series: { id: string } | null } | null; onClose: () => void; onDone: (title: string | null) => void;
}) {
  const [list, setList] = useState<SeriesCard[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    setAdding(false);
    setName("");
    seriesList().then(setList).catch(() => setList([]));
  }, [note]);

  const pick = async (s: { id: string; title: string } | null) => {
    if (!note) return;
    setBusy(s?.id ?? "none");
    try {
      await setNoteSeries(note.id, s?.id ?? null);
      onClose();
      onDone(s?.title ?? null);
    } catch (e) {
      Alert.alert("Couldn't change the series", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(null);
    }
  };
  const createAndPick = async () => {
    if (!name.trim()) return;
    setBusy("new");
    try {
      const s = await createSeries(name);
      await pick(s);
    } catch (e) {
      setBusy(null);
      Alert.alert("Couldn't create the series", e instanceof Error ? e.message : "Try again.");
    }
  };

  const current = note?.series?.id ?? null;
  return (
    <Sheet visible={!!note} onClose={onClose} title="Add to a series" gap={14}>
      {!list ? <ActivityIndicator color={color.muted} style={{ marginVertical: 20 }} /> : (
        <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
          {current ? (
            <Row label="No series" sub="Take it out of its series" selected={false} busy={busy === "none"} onPress={() => pick(null)} />
          ) : null}
          {list.length ? <Caption style={{ marginTop: current ? 10 : 0, marginBottom: 4 }}>YOUR SERIES</Caption> : null}
          {list.map((s) => (
            <Fragment key={s.id}>
              <Row label={s.title} sub={plural(s.count, "note")} selected={s.id === current} busy={busy === s.id} onPress={() => (s.id === current ? onClose() : pick(s))} />
            </Fragment>
          ))}
        </ScrollView>
      )}
      {adding ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}><NameField value={name} onChange={setName} onSubmit={createAndPick} /></View>
          <Pressable
            accessibilityRole="button"
            onPress={createAndPick}
            disabled={!name.trim() || busy === "new"}
            style={({ pressed }) => ({ height: 54, paddingHorizontal: 18, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: name.trim() ? color.inverse : color.tray, opacity: pressed ? 0.7 : 1 })}
          >
            {busy === "new" ? <ActivityIndicator color={color.onInverse} /> : <T size={15} weight="medium" tone={name.trim() ? color.onInverse : color.muted}>Add</T>}
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={({ pressed }) => ({ height: 50, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.6 : 1 })}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: color.field, alignItems: "center", justifyContent: "center" }}>
            <Plus size={18} color={color.ink} />
          </View>
          <T size={16} weight="medium">New series</T>
        </Pressable>
      )}
    </Sheet>
  );
}

function Row({ label, sub, selected, busy, onPress }: { label: string; sub?: string; selected: boolean; busy: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => ({ height: 58, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: selected ? color.accentSoft : color.field, alignItems: "center", justifyContent: "center" }}>
        <Layers size={17} color={selected ? color.coral : color.ink} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={16} weight="medium" tone={color.text} lines={1}>{label}</T>
        {sub ? <T size={13} tone={color.muted}>{sub}</T> : null}
      </View>
      {busy ? <ActivityIndicator size="small" color={color.muted} /> : selected ? <Check size={18} color={color.coral} /> : null}
    </Pressable>
  );
}
