import DateTimePicker from "@react-native-community/datetimepicker";
import { askAiConsent } from "~/lib/ai-consent";
import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { router } from "expo-router";
import {
  BookOpen, Calendar, Camera, Check, ChevronDown, ChevronLeft, Copy, Crosshair, Download, Image as ImageIcon, Layers, MapPin, Mic, Play, ScanLine, Search, Star,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { Bubble, Caption, Sheet, SheetRow } from "~/components/sheet";
import { T } from "~/components/ui";
import { ApiError } from "~/lib/api";
import { longDate, passageLabel } from "~/lib/notes";
import { clock } from "~/lib/recording";
import {
  bibleVersions, notesWithRef, passage as getPassage, preferredBible, readPhoto, recentLocations, summarise, type BibleVersion, type Passage,
} from "~/lib/sermon";
import { color, font, track } from "~/theme";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/* ---------- head chips ---------- */

/** Figma meta chip: 34pt, #f7f7f7, fully rounded. */
export function MetaChip({ children, onPress, label, square, active }: { children: React.ReactNode; onPress?: () => void; label: string; square?: boolean; active?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 34, borderRadius: 32, flexDirection: "row", alignItems: "center", gap: 8,
        ...(square ? { width: 34, justifyContent: "center" as const } : { paddingHorizontal: 12 }),
        backgroundColor: active ? color.accentSoft : color.field, opacity: pressed ? 0.7 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

export const chipText = { fontFamily: font.medium, fontSize: 14, color: color.text, letterSpacing: track(14) } as const;

/* ---------- note details ---------- */

function shortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Every detail of a sermon note in one place, opened from the ⋮ menu. */
export function DetailsSheet({ visible, onClose, preacher, series, location, date, onPreacher, onSeries, onLocation, onDate }: {
  visible: boolean; onClose: () => void; preacher: string | null; series: string | null; location: string | null; date: string;
  onPreacher: () => void; onSeries: () => void; onLocation: () => void; onDate: (iso: string) => void;
}) {
  const [picking, setPicking] = useState(false);
  useEffect(() => { if (!visible) setPicking(false); }, [visible]);
  const [y, m, d] = date.split("-").map(Number);
  const icon = (I: typeof Mic) => <Bubble><I size={18} color={color.icon} strokeWidth={1.6} /></Bubble>;
  return (
    <Sheet visible={visible} onClose={onClose} title="Note details" action={{ label: "Done", onPress: onClose }}>
      <View style={{ gap: 4 }}>
        <SheetRow icon={icon(Mic)} label="Preacher" value={preacher} onPress={onPreacher} />
        <SheetRow icon={icon(Layers)} label="Series" value={series} placeholder="None" onPress={onSeries} />
        <SheetRow icon={icon(MapPin)} label="Location" value={location} onPress={onLocation} />
        <SheetRow icon={icon(Calendar)} label="Date" value={shortDate(date)} onPress={() => setPicking((p) => !p)} />
        {picking ? (
          <DateTimePicker
            value={new Date(y, m - 1, d)}
            mode="date"
            display="inline"
            accentColor={color.coral}
            maximumDate={new Date()}
            onChange={(_, picked) => picked && onDate(isoDate(picked))}
          />
        ) : null}
      </View>
    </Sheet>
  );
}

/* ---------- location ---------- */

function splitPlace(s: string) {
  const i = s.indexOf(",");
  return i > 0 ? { title: s.slice(0, i).trim(), sub: s.slice(i + 1).trim() } : { title: s, sub: null };
}

/** "Where are you?": type a place, use the phone's location, or pick a recent one. */
export function LocationSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (place: string | null) => void }) {
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [locating, setLocating] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setQ("");
    recentLocations().then(setRecent).catch(() => setRecent([]));
  }, [visible]);
  const shown = q.trim() ? recent.filter((r) => r.toLowerCase().includes(q.trim().toLowerCase())) : recent;

  const here = async () => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error("Allow location for Scriptr in Settings to use where you are.");
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const [place] = await Location.reverseGeocodeAsync(pos.coords);
      const name = place?.name && place.name !== place.street ? place.name : place?.street;
      const area = [place?.district ?? place?.subregion, place?.city].filter(Boolean).join(", ");
      const text = [name, area].filter(Boolean).join(", ");
      if (!text) throw new Error("Couldn't work out where you are. Type the place instead.");
      onPick(text);
    } catch (e) {
      Alert.alert("Couldn't get your location", errText(e));
    } finally {
      setLocating(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Where are you?" action={{ label: "Skip", onPress: onClose, tone: "grey" }}>
      <View style={{ height: 50, borderRadius: 14, backgroundColor: color.field, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Search size={18} color={color.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search for a church or place"
          placeholderTextColor={color.muted}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={() => q.trim() && onPick(q.trim())}
          maxFontSizeMultiplier={1.4}
          style={{ flex: 1, alignSelf: "stretch", fontFamily: font.regular, fontSize: 16, color: color.text, letterSpacing: track(16), paddingVertical: 0 }}
        />
      </View>
      {q.trim() ? (
        <SheetRow height={52} icon={<Bubble tone="coral"><MapPin size={18} color={color.coral} /></Bubble>} label={`Use “${q.trim()}”`} tone={color.coral} onPress={() => onPick(q.trim())} />
      ) : (
        <SheetRow
          height={52}
          icon={<Bubble tone="coral">{locating ? <ActivityIndicator size="small" color={color.coral} /> : <Crosshair size={18} color={color.coral} />}</Bubble>}
          label="Use my current location"
          tone={color.coral}
          onPress={locating ? undefined : here}
        />
      )}
      {shown.length ? (
        <View style={{ gap: 2 }}>
          <Caption style={{ marginBottom: 6 }}>RECENT</Caption>
          {shown.map((r) => {
            const p = splitPlace(r);
            return <SheetRow key={r} height={56} icon={<Bubble><MapPin size={18} color={color.icon} strokeWidth={1.6} /></Bubble>} label={p.title} sub={p.sub} onPress={() => onPick(r)} />;
          })}
        </View>
      ) : null}
    </Sheet>
  );
}

/* ---------- scripture preview ---------- */

const UNLICENSED = "NIV, ESV, NKJV and NLT aren’t available — they aren’t licensed for free use.";

/** Tapping a coral reference: the verse, a translation switch, and Copy / Insert / other notes. */
export function PreviewSheet({ refKey, noteId, onClose, onInsert }: {
  refKey: string | null; noteId: string; onClose: () => void; onInsert: (p: Passage) => void;
}) {
  const [bible, setBible] = useState<string | null>(null);
  const [versions, setVersions] = useState<BibleVersion[]>([]);
  const [text, setText] = useState<Passage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"verse" | "translation" | "notes">("verse");
  const [others, setOthers] = useState<{ id: string; title: string; note_date: string }[] | null>(null);

  useEffect(() => {
    if (!refKey) return;
    setView("verse");
    setOthers(null);
    notesWithRef(refKey, noteId).then(setOthers).catch(() => setOthers([]));
    if (bible === null) preferredBible().then((b) => setBible(b ?? "")).catch(() => setBible(""));
    if (!versions.length) bibleVersions().then((v) => setVersions(v.versions)).catch(() => undefined);
  }, [refKey, noteId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!refKey || bible === null) return;
    setText(null);
    setError(null);
    getPassage(refKey, bible || null).then(setText).catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't load this passage."));
  }, [refKey, bible]);

  const label = refKey ? passageLabel(refKey) ?? refKey : "";
  const current = text?.abbreviation ?? versions.find((v) => v.id === bible)?.abbreviation ?? "";
  const act = (I: typeof Copy, title: string, onPress: () => void, disabled?: boolean) => (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => ({ flex: 1, height: 48, borderRadius: 14, backgroundColor: color.field, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}>
      <I size={17} color={color.icon} strokeWidth={1.6} />
      <T size={14} weight="medium" tone={color.icon}>{title}</T>
    </Pressable>
  );

  if (view === "translation") {
    return (
      <Sheet visible={!!refKey} onClose={onClose} title="Translation" gap={16} left={<Pressable accessibilityLabel="Back" hitSlop={10} onPress={() => setView("verse")}><ChevronLeft size={20} color={color.ink} /></Pressable>}>
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 2 }}>
          {versions.map((v) => {
            const on = v.abbreviation === current;
            return (
              <Pressable key={v.id} accessibilityRole="button" onPress={() => { setBible(v.id); setView("verse"); }} style={{ height: 52, flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ flex: 1, gap: 1 }}>
                  <T size={16} weight="medium" tone={on ? color.coral : color.text}>{v.abbreviation}</T>
                  <T size={13} tone={color.muted} lines={1}>{v.name}</T>
                </View>
                {on ? <Check size={18} color={color.coral} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
        <T size={13} tone={color.muted} style={{ lineHeight: 19.5, paddingTop: 4 }}>{UNLICENSED}</T>
      </Sheet>
    );
  }

  if (view === "notes") {
    return (
      <Sheet visible={!!refKey} onClose={onClose} title={label} left={<Pressable accessibilityLabel="Back" hitSlop={10} onPress={() => setView("verse")}><ChevronLeft size={20} color={color.ink} /></Pressable>}>
        <ScrollView style={{ maxHeight: 420 }}>
          {(others ?? []).map((n) => (
            <SheetRow key={n.id} label={n.title || "Untitled"} sub={longDate(n.note_date)} onPress={() => { onClose(); router.push(`/note/${n.id}`); }} />
          ))}
        </ScrollView>
      </Sheet>
    );
  }

  return (
    <Sheet visible={!!refKey} onClose={onClose} gap={18}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <T size={22} weight="semibold" lines={1} style={{ flex: 1 }}>{label}</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Change translation" onPress={() => setView("translation")} style={{ height: 32, borderRadius: 32, paddingHorizontal: 12, backgroundColor: color.field, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <T size={13} weight="medium" tone={color.text}>{current || "…"}</T>
          <ChevronDown size={13} color={color.icon} />
        </Pressable>
      </View>
      {text ? (
        <ScrollView style={{ maxHeight: 280 }}>
          <T size={17} tone="#333" style={{ lineHeight: 27.2 }}>{text.text.replace(/\[\d+\]\s*/g, "")}</T>
        </ScrollView>
      ) : error ? (
        <T size={15} tone={color.danger}>{error}</T>
      ) : (
        <ActivityIndicator color={color.muted} style={{ alignSelf: "flex-start" }} />
      )}
      <View style={{ flexDirection: "row", gap: 10 }}>
        {act(Copy, "Copy", async () => {
          if (!text) return;
          await Clipboard.setStringAsync(`${text.text.replace(/\[\d+\]\s*/g, "")} — ${text.reference} (${text.abbreviation})`);
          onClose();
        }, !text)}
        {act(Download, "Insert", () => text && onInsert(text), !text)}
        {act(BookOpen, others === null ? "Notes" : `${others.length} note${others.length === 1 ? "" : "s"}`, () => setView("notes"), !others?.length)}
      </View>
    </Sheet>
  );
}

/* ---------- photo ---------- */

/** "Add to this note": read a notebook page (camera or library) into text you check before it goes in. */
export function PhotoSheet({ visible, onClose, onText }: { visible: boolean; onClose: () => void; onText: (text: string) => void }) {
  const [reading, setReading] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => { if (!visible) { setDraft(null); setReading(false); } }, [visible]);

  const pick = async (source: "camera" | "library") => {
    if (!(await askAiConsent("photo"))) return;
    try {
      const perm = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) throw new Error(source === "camera" ? "Allow camera access for Scriptr in Settings." : "Allow photo access for Scriptr in Settings.");
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.6, base64: true, allowsEditing: false };
      const res = source === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      const asset = res.canceled ? null : res.assets[0];
      if (!asset?.base64) return;
      setReading(true);
      const { text } = await readPhoto(`data:${asset.mimeType ?? "image/jpeg"};base64,${asset.base64}`);
      setDraft(text.trim());
    } catch (e) {
      const msg = errText(e);
      Alert.alert("Couldn't read the photo", /camera not available|simulator/i.test(msg) ? "This device has no camera. Choose a photo from the library instead." : msg);
    } finally {
      setReading(false);
    }
  };

  if (draft !== null) {
    return (
      <Sheet visible={visible} onClose={onClose} title="Check the text" action={{ label: "Add", onPress: () => { if (draft.trim()) onText(draft.trim()); } }}>
        <T size={13} tone={color.muted}>Fix anything that was misread, then add it to the note.</T>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          style={{ minHeight: 180, maxHeight: 360, borderRadius: 14, backgroundColor: color.field, padding: 14, fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: color.text, textAlignVertical: "top" }}
        />
      </Sheet>
    );
  }

  const row = (I: typeof Camera, label: string, sub: string | null, coral: boolean, onPress: () => void) => (
    <SheetRow height={64} gap={14} icon={<Bubble size={44} tone={coral ? "coral" : "field"}><I size={21} color={coral ? color.coral : color.icon} strokeWidth={1.6} /></Bubble>} label={label} sub={sub} onPress={reading ? undefined : onPress} />
  );
  return (
    <Sheet visible={visible} onClose={onClose} title="Add to this note" gap={16}>
      {reading ? (
        <View style={{ height: 200, alignItems: "center", justifyContent: "center", gap: 12 }}>
          <ActivityIndicator color={color.coral} />
          <T size={15} tone={color.grey}>Reading your page…</T>
        </View>
      ) : (
        <View style={{ gap: 4 }}>
          {row(ScanLine, "Scan a notebook page", "Handwriting is read and checked by you", true, () => pick("camera"))}
          {row(Camera, "Take a photo", "Of a slide or a printed page", false, () => pick("camera"))}
          {row(ImageIcon, "Choose from library", null, false, () => pick("library"))}
        </View>
      )}
      <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => ({ height: 56, borderRadius: 16, backgroundColor: color.tray, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
        <T size={16} weight="medium" tone={color.icon}>Cancel</T>
      </Pressable>
    </Sheet>
  );
}

/* ---------- recording ---------- */

const BARS = 22;

/** Figma recording bar: coral tint, red dot, timer, live level bars and a stop button. */
export function RecordingBar({ ms, levels, onStop }: { ms: number; levels: number[]; onStop: () => void }) {
  return (
    <View style={{ height: 56, borderRadius: 20, backgroundColor: color.accentSoft, paddingLeft: 16, paddingRight: 8, flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 18 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#ff3b30" }} />
      <T size={16} weight="medium" tone={color.text} style={{ fontVariant: ["tabular-nums"] }}>{clock(ms)}</T>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 3, overflow: "hidden" }}>
        {Array.from({ length: BARS }, (_, i) => {
          const l = levels[levels.length - BARS + i] ?? 0;
          return <View key={i} style={{ width: 3, borderRadius: 2, height: 6 + Math.round(l * 28), backgroundColor: color.coralLight }} />;
        })}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Stop recording" onPress={onStop} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color.coral, alignItems: "center", justifyContent: "center" }}>
        <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: "#fff" }} />
      </Pressable>
    </View>
  );
}

export type RecordingCard = { ms: number; status: "uploading" | "transcribing" | "added" | "saved" | "error"; error?: string; uri: string; id?: string };

/** Below the note once a recording stops: its length and where the transcript is up to. */
export function RecordingCardView({ card, playing, onPlay, onRetry }: { card: RecordingCard; playing: boolean; onPlay: () => void; onRetry: () => void }) {
  const sub = card.status === "uploading" ? "Saving the recording…" : card.status === "transcribing" ? "Writing the transcript…" : card.status === "added" ? "Transcript added to the note" : card.status === "saved" ? "Recording saved. Tap to add a transcript." : card.error ?? "Couldn't transcribe. Tap to try again.";
  return (
    <Pressable onPress={card.status === "error" || card.status === "saved" ? onRetry : undefined} style={{ height: 68, borderRadius: 20, backgroundColor: color.field, paddingLeft: 14, paddingRight: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? "Pause" : "Play recording"} onPress={onPlay} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color.coral, alignItems: "center", justifyContent: "center" }}>
        {playing ? <View style={{ flexDirection: "row", gap: 4 }}><View style={{ width: 4, height: 14, borderRadius: 1, backgroundColor: "#fff" }} /><View style={{ width: 4, height: 14, borderRadius: 1, backgroundColor: "#fff" }} /></View> : <Play size={16} color="#fff" fill="#fff" />}
      </Pressable>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={16} weight="medium" tone={color.text} style={{ lineHeight: 22.4 }}>{`Recording · ${clock(card.ms)}`}</T>
        <T size={13} tone={card.status === "error" ? color.danger : "#9a9a9a"} lines={2}>{sub}</T>
      </View>
      {card.status === "uploading" || card.status === "transcribing" ? <ActivityIndicator size="small" color={color.muted} /> : null}
    </Pressable>
  );
}

/* ---------- summary ---------- */

/** Dashed "Summarise this note" card; the summary opens in a sheet with the option to add it to the note. */
export function SummaryCard({ text, onAdd }: { text: () => string; onAdd: (bullets: string[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [bullets, setBullets] = useState<string[] | null>(null);
  const go = async () => {
    const body = text().trim();
    if (body.length < 40) return Alert.alert("Nothing to summarise yet", "Write a little more first.");
    if (!(await askAiConsent("summary"))) return;
    setBusy(true);
    try {
      const r = await summarise(body);
      setBullets(r.bullets.length ? r.bullets : [r.summary]);
    } catch (e) {
      Alert.alert("Couldn't summarise", errText(e));
    } finally {
      setBusy(false);
    }
  };
  const list = useMemo(() => bullets ?? [], [bullets]);
  return (
    <>
      <Pressable accessibilityRole="button" onPress={busy ? undefined : go} style={({ pressed }) => ({ height: 60, borderRadius: 20, borderWidth: 1.4, borderStyle: "dashed", borderColor: "#ededed", paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.6 : 1 })}>
        <Star size={20} color={color.coral} fill={color.coral} />
        <T size={16} weight="medium" tone={color.text} style={{ flex: 1, lineHeight: 22.4 }}>Summarise this note</T>
        {busy ? <ActivityIndicator size="small" color={color.muted} /> : <T size={12} weight="medium" tone="#9a9a9a">AI</T>}
      </Pressable>
      <Sheet visible={!!bullets} onClose={() => setBullets(null)} title="Summary" action={{ label: "Add to note", onPress: () => { onAdd(list); setBullets(null); } }}>
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10 }}>
          {list.map((b, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 10 }}>
              <T size={16} tone={color.coral}>•</T>
              <T size={16} tone={color.text} style={{ flex: 1, lineHeight: 24 }}>{b}</T>
            </View>
          ))}
        </ScrollView>
      </Sheet>
    </>
  );
}
