import { EditorKeyboardAvoidingView, useBridgeState, useScrollToCaret, type CaretScrollView } from "@10play/tentap-editor";
import { askAiConsent } from "~/lib/ai-consent";
import {
  RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState,
} from "expo-audio";
import { router, useLocalSearchParams } from "expo-router";
import { BookOpen, Bookmark, Check, ChevronDown, EllipsisVertical, MapPin, Mic, Plus, Tag, User } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActionSheetIOS, Alert, Keyboard, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { parseSingleRef, refKey } from "@shared/scripture/parse";
import type { TiptapDoc } from "@shared/types";
import { BodyEditor, useBodyEditor } from "~/components/body-editor";
import { EditorToolbar, FormatTray, ScriptureTray, type Tray } from "~/components/editor-toolbar";
import { RichText } from "~/components/rich-text";
import {
  chipText, DetailsSheet, LocationSheet, MetaChip, PhotoSheet, PreviewSheet, RecordingBar, RecordingCardView, SummaryCard, type RecordingCard,
} from "~/components/sermon";
import { MenuRow, MenuSep, Popover, type Anchor } from "~/components/sheet";
import { BackButton, CircleButton, Empty, Loading, T } from "~/components/ui";
import { ShareGroupSheet } from "~/components/share-group-sheet";
import { ApiError } from "~/lib/api";
import { docText, forApp, paragraphs, sameDoc } from "~/lib/doc";
import { cmd, run } from "~/lib/editor-commands";
import { recentScriptures } from "~/lib/home";
import { getNote, isSaved, longDate, passageLabel, seriesList, setSaved, type FullNote, type SavePatch, type SeriesCard } from "~/lib/notes";
import { hasPending, onPendingChange, persistNote, trashNoteAnywhere } from "~/lib/offline-notes";
import { transcribe, uploadRecording } from "~/lib/recording";
import { createSeries, preferredBible, recentPreachers, setNoteSeries, warmPassages } from "~/lib/sermon";
import { OfflineError } from "~/lib/cache";
import { useOnline } from "~/lib/net";
import { color, font, track } from "~/theme";

type SaveState = "idle" | "saving" | "saved" | "local" | "error";

function Chip({ icon, children, dark }: { icon: ReactNode; children: ReactNode; dark?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 44, borderRadius: 999, paddingHorizontal: 16, backgroundColor: dark ? color.inverse : color.sunken, maxWidth: 260 }}>
      {icon}
      {children}
    </View>
  );
}

const chipInput = { fontFamily: font.medium, fontSize: 15, color: color.ink, minWidth: 90, maxWidth: 200, paddingVertical: 0 } as const;

/** Loads the note, then mounts the editor with its content. "Load the latest" remounts it. */
export default function NoteScreen() {
  const { id, record } = useLocalSearchParams<{ id: string; record?: string }>();
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState<FullNote | null>(null);
  const [missing, setMissing] = useState<null | "gone" | "offline">(null);
  const [loads, setLoads] = useState(0);

  const load = useCallback(async () => {
    const n = await getNote(id);
    if (!n) return setMissing("gone");
    setNote(n);
    setLoads((c) => c + 1);
  }, [id]);

  useEffect(() => {
    load().catch((e) => setMissing(e instanceof OfflineError ? "offline" : "gone"));
  }, [load]);

  if (missing) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top + 10, paddingHorizontal: 20 }}>
        <BackButton onPress={() => router.back()} />
        <View style={{ marginTop: 40 }}>
          {missing === "offline"
            ? <Empty title="Not on this phone yet" body="This note hasn't been saved for offline use yet. It will open when you're back online." />
            : <Empty title="Note not found" body="It may have been deleted." />}
        </View>
      </View>
    );
  }
  if (!note) return <View style={{ flex: 1, paddingTop: insets.top }}><Loading /></View>;
  return <NoteEditor key={loads} initial={note} reload={load} autoRecord={record === "1" && loads === 1} />;
}

/** Speech at 32 kbps mono: small files, and what the web records at. */
const VOICE = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 32000, sampleRate: 22050, isMeteringEnabled: true };

function NoteEditor({ initial, reload, autoRecord = false }: { initial: FullNote; reload: () => Promise<void>; autoRecord?: boolean }) {
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState(initial);
  const [passage, setPassage] = useState(passageLabel(initial.primary_scripture) ?? "");
  const [state, setState] = useState<SaveState>("idle");
  // React Native 0.88 types ScrollView refs differently from what TenTap declares; the instance has scrollTo.
  const scrollRef = useRef<CaretScrollView>(null);

  const online = useOnline();

  // Get this note's verses ready in the background, so tapping a reference shows the text at once.
  useEffect(() => {
    let live = true;
    // After the opening animation, so it never slows the note appearing.
    const timer = setTimeout(async () => {
      const text = [initial.primary_scripture ? passageLabel(initial.primary_scripture) : "", initial.content_text ?? ""].join("\n");
      await warmPassages(text, await preferredBible(), () => live);
    }, 400);
    return () => { live = false; clearTimeout(timer); };
  }, [initial.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Saved on this phone" becomes "Saved" as soon as the background sync sends this note.
  useEffect(() => onPendingChange(() => {
    if (!hasPending(initial.id)) setState((st) => (st === "local" ? "saved" : st));
  }), [initial.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const revision = useRef(initial.revision);
  const lastDoc = useRef<TiptapDoc>(forApp(initial.content));
  const pending = useRef<SavePatch>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef(false);
  const conflicted = useRef(false);

  const sermon = note.note_type === "sermon";
  // Every note is editable: anything the editors can't hold is converted (see forApp).
  const editable = true;
  const body = useMemo(() => forApp(initial.content), [initial.content]);

  const flush = useCallback(async (force = false) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (saving.current || !Object.keys(pending.current).length) return;
    if (conflicted.current && !force) return;
    const patch = pending.current;
    pending.current = {};
    saving.current = true;
    setState("saving");
    try {
      // Online this saves now; offline (or for a note made offline) it waits on the phone and syncs later.
      const saved = await persistNote(initial.id, patch, revision.current, { note_type: initial.note_type, title: initial.title }, force);
      revision.current = saved.revision;
      conflicted.current = false;
      setState(saved.offline ? "local" : "saved");
    } catch (e) {
      pending.current = { ...patch, ...pending.current };
      setState("error");
      if (e instanceof ApiError && e.status === 409) {
        conflicted.current = true;
        Alert.alert("This note changed somewhere else", "It was edited on another device since you opened it.", [
          { text: "Load the latest", onPress: () => { pending.current = {}; reload(); } },
          { text: "Keep my version", style: "destructive", onPress: () => flush(true) },
        ]);
      }
    } finally {
      saving.current = false;
    }
    // Edits made while this save was running go out next.
    if (Object.keys(pending.current).length && !conflicted.current) timer.current = setTimeout(() => flush(), 800);
  }, [initial.id, reload]);

  const change = useCallback((patch: SavePatch) => {
    pending.current = { ...pending.current, ...patch };
    setState("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => flush(), 800);
  }, [flush]);

  const editField = (patch: SavePatch) => {
    setNote((n) => ({ ...n, ...patch }) as FullNote);
    change(patch);
  };

  // Only count body changes once the user has been in the editor (or used a tray),
  // so opening a note never rewrites it, even if the editor normalises the document.
  const touched = useRef(false);
  const editor = useBodyEditor(body, sermon ? "Start writing. Any scripture you mention gets linked for you." : "Start your study…", (doc) => {
    const clean = forApp(doc); // pasted text brings styles the web editor can't hold
    if (!touched.current || sameDoc(clean, lastDoc.current)) return;
    lastDoc.current = clean;
    change({ content: clean });
  });
  useScrollToCaret(editor, scrollRef);
  const { isFocused: focused, isReady } = useBridgeState(editor);
  if (focused) touched.current = true;
  /** For changes made from the app's own controls (trays, inserts) rather than typing. */
  const edit = (chain: string) => {
    touched.current = true;
    run(editor, chain);
  };

  // Save straight away when leaving the screen.
  useEffect(() => () => void flush(), [flush]);

  /* ---------- trays (take the keyboard's place) ---------- */
  const [tray, setTray] = useState<Tray>(null);
  const [keyboard, setKeyboard] = useState(336);
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardWillShow", (e) => {
      setKeyboard(e.endCoordinates.height);
      setTray(null);
    });
    return () => sub.remove();
  }, []);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    if (tray === "scripture") recentScriptures(8).then((keys) => setRecent(keys.map((k) => passageLabel(k) ?? k))).catch(() => undefined);
    if (tray) touched.current = true;
  }, [tray]);
  const dismiss = () => {
    setTray(null);
    editor.blur();
    Keyboard.dismiss();
  };

  /* ---------- menus under the chips ---------- */
  const [menu, setMenu] = useState<{ kind: "series" | "preacher"; anchor: Anchor } | null>(null);
  // RN 0.88 types View refs as elements; the native instance has measureInWindow.
  type Measurable = { measureInWindow(cb: (x: number, y: number, w: number, h: number) => void): void };
  const seriesChip = useRef<Measurable | null>(null);
  const preacherChip = useRef<Measurable | null>(null);
  const openMenu = (kind: "series" | "preacher") => {
    const target = (kind === "series" ? seriesChip : preacherChip).current;
    target?.measureInWindow((x, y, width, height) => setMenu({ kind, anchor: { x, y, width, height } }));
  };

  const [series, setSeries] = useState<SeriesCard[]>([]);
  const [newSeries, setNewSeries] = useState<string | null>(null);
  useEffect(() => {
    if (menu?.kind === "series") seriesList(20).then(setSeries).catch(() => undefined);
    if (menu?.kind !== "series") setNewSeries(null);
  }, [menu?.kind]);
  const pickSeries = async (s: { id: string; title: string } | null) => {
    setMenu(null);
    const before = note.series;
    setNote((n) => ({ ...n, series: s }));
    try {
      await setNoteSeries(note.id, s?.id ?? null);
    } catch (e) {
      setNote((n) => ({ ...n, series: before }));
      Alert.alert("Couldn't change the series", e instanceof Error ? e.message : "Try again.");
    }
  };
  const addSeries = async () => {
    try {
      const s = await createSeries(newSeries ?? "");
      await pickSeries(s);
    } catch (e) {
      Alert.alert("Couldn't add the series", e instanceof Error ? e.message : "Try again.");
    }
  };

  const [preacherDraft, setPreacherDraft] = useState<string | null>(null);
  const [preachers, setPreachers] = useState<string[]>([]);
  const editPreacher = () => {
    setPreacherDraft(note.minister_name ?? "");
    recentPreachers().then(setPreachers).catch(() => undefined);
    setTimeout(() => openMenu("preacher"), 50);
  };
  const savePreacher = (name: string | null) => {
    const v = name?.trim() || null;
    setPreacherDraft(null);
    setMenu(null);
    if (v !== (note.minister_name ?? null)) editField({ minister_name: v });
  };
  const typed = preacherDraft?.trim() ?? "";
  const matches = preachers.filter((p) => !typed || (p.toLowerCase().includes(typed.toLowerCase()) && p.toLowerCase() !== typed.toLowerCase())).slice(0, 4);

  /* ---------- sheets ---------- */
  const [sheet, setSheet] = useState<"details" | "location" | "photo" | "share" | null>(null);

  /* ---------- saved (bookmark) ---------- */
  // null while unknown, or when saving isn't available (offline, or a note not synced yet).
  const [saved, setSavedState] = useState<boolean | null>(null);
  useEffect(() => {
    if (!/^[0-9a-f-]{36}$/i.test(note.id)) return;
    let live = true;
    if (!online) return;
    isSaved(note.id).then((v) => { if (live) setSavedState(v); }).catch(() => undefined);
    return () => { live = false; };
  }, [note.id, online]);
  const toggleSaved = async () => {
    if (saved === null) return;
    const next = !saved;
    setSavedState(next);
    try { await setSaved(note.id, next); }
    catch (e) { setSavedState(!next); Alert.alert(next ? "Couldn't save this note" : "Couldn't remove it", e instanceof Error ? e.message : "Try again."); }
  };
  const [preview, setPreview] = useState<string | null>(null);
  const more = () => {
    const trash = () =>
      Alert.alert("Move this note to the trash?", "You can restore it from the trash on the web.", [
        { text: "Cancel", style: "cancel" },
        { text: "Move to trash", style: "destructive", onPress: async () => {
          try {
            pending.current = {};
            await trashNoteAnywhere(note.id);
            router.back();
          } catch (e) {
            Alert.alert("Couldn't move it", e instanceof Error ? e.message : "Try again.");
          }
        } },
      ]);
    // Note details holds the sermon fields; a study's passage and theme are edited in its chips.
    const actions: [string, () => void][] = [...(sermon ? [["Note details", () => setSheet("details")] as [string, () => void]] : []), ["Share with a group", () => setSheet("share")], ["Move to trash", trash]];
    const options = [...actions.map((a) => a[0]), "Cancel"];
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: actions.length, destructiveButtonIndex: actions.length - 1 }, (i) => actions[i]?.[1]());
    } else {
      Alert.alert("Note", undefined, [...actions.map(([text, onPress]) => ({ text, onPress })), { text: "Cancel", style: "cancel" as const }]);
    }
  };

  /* ---------- recording ---------- */
  const recorder = useAudioRecorder(VOICE);
  const rec = useAudioRecorderState(recorder, 150);
  const [levels, setLevels] = useState<number[]>([]);
  const [card, setCard] = useState<RecordingCard | null>(null);
  const started = useRef("");
  useEffect(() => {
    if (!rec.isRecording) return;
    const db = rec.metering ?? -60;
    setLevels((l) => [...l.slice(-40), Math.max(0, Math.min(1, (db + 55) / 55))]);
  }, [rec.durationMillis, rec.isRecording, rec.metering]);

  const startRecording = async () => {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) return Alert.alert("Microphone is off", "Allow microphone access for Scriptr in Settings to record the sermon.");
      // Keep recording when the screen locks or you switch apps: sermons run long. Other audio pauses meanwhile.
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, allowsBackgroundRecording: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" });
      await recorder.prepareToRecordAsync();
      started.current = new Date().toISOString();
      setLevels([]);
      recorder.record();
    } catch (e) {
      Alert.alert("Recording couldn't start", e instanceof Error ? e.message : "Try again.");
    }
  };

  const finish = async (uri: string, ms: number, saved?: string) => {
    if (!saved) setCard({ ms, uri, status: "uploading" });
    let id = saved;
    try {
      // After the phone has been locked, iOS often drops the first request ("network connection was lost"): retry once.
      id ??= await uploadRecording(note.id, uri, ms, started.current).catch(async (e) => {
        if (!/network|fetch failed|timed out/i.test(e instanceof Error ? e.message : "")) throw e;
        await new Promise((r) => setTimeout(r, 1500));
        return uploadRecording(note.id, uri, ms, started.current);
      });
      // Transcripts use an outside AI service: ask first. Said no: the recording stays, tap the card to transcribe later.
      if (!(await askAiConsent("transcript"))) return setCard({ ms, uri, id, status: "saved" });
      setCard({ ms, uri, id, status: "transcribing" });
      const t = await transcribe(id);
      if (t.content?.trim()) edit(cmd.append([{ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Transcript" }] }, ...paragraphs(t.content)]));
      setCard({ ms, uri, status: "added" });
    } catch (e) {
      setCard({ ms, uri, id, status: "error", error: e instanceof Error ? e.message : undefined });
    }
  };

  // "Record a sermon" from the + menu opens a new note already recording.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoRecord || autoStarted.current) return;
    autoStarted.current = true;
    startRecording();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRecord]);

  const stopRecording = async () => {
    const ms = rec.durationMillis;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, allowsBackgroundRecording: false, shouldPlayInBackground: false }).catch(() => undefined);
    if (recorder.uri) finish(recorder.uri, ms);
  };

  const player = useAudioPlayer(card?.uri ?? null);
  const playback = useAudioPlayerStatus(player);
  const play = () => {
    if (playback.playing) return player.pause();
    if (playback.didJustFinish || (playback.duration && playback.currentTime >= playback.duration - 0.2)) player.seekTo(0);
    player.play();
  };

  const status = rec.isRecording ? "Recording" : state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "local" ? "Saved on this phone" : state === "error" ? "Not saved" : "";
  const showToolbar = editable && (focused || !!tray);

  return (
    <EditorKeyboardAvoidingView style={{ flex: 1, backgroundColor: color.surface }}>
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 20, paddingBottom: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <BackButton onPress={() => { flush(); router.back(); }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <T size={13} tone={state === "error" ? color.danger : color.muted}>{status}</T>
          {!sermon ? (
            <View style={{ backgroundColor: color.studyTint, borderRadius: 999, paddingHorizontal: 12, height: 30, justifyContent: "center" }}>
              <T size={13} weight="medium" tone={color.study}>Study</T>
            </View>
          ) : null}
          {saved !== null ? (
            <View style={{ width: 40, height: 40 }}>
              <CircleButton label={saved ? "Remove from saved" : "Save note"} tone="field" onPress={toggleSaved}>
                <Bookmark size={19} color={color.ink} fill={saved ? color.ink : "none"} />
              </CircleButton>
            </View>
          ) : null}
          <View style={{ width: 40, height: 40 }}>
            <CircleButton label="More" tone="field" onPress={more}>
              <EllipsisVertical size={20} color={color.ink} />
            </CircleButton>
          </View>
        </View>
      </View>

      <ScrollView ref={scrollRef as never} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 48 }}>
        <TextInput
          value={note.title}
          onChangeText={(title) => editField({ title })}
          placeholder={sermon ? "Sermon title" : "Study title"}
          placeholderTextColor="#c8c8c8"
          selectionColor={color.coral}
          multiline
          scrollEnabled={false}
          style={{ fontFamily: font.semibold, fontSize: 28, lineHeight: 33.6, letterSpacing: track(28), color: color.ink, paddingTop: 0, paddingBottom: 0 }}
        />
        <T size={13} tone={color.muted} style={{ marginTop: 14 }}>{longDate(note.note_date)}</T>

        {sermon ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 }}>
            <View ref={preacherChip as never} collapsable={false}>
              {preacherDraft !== null ? (
                <View style={{ height: 34, borderRadius: 32, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1.5, borderColor: color.coral, backgroundColor: color.surface }}>
                  <Mic size={16} color={color.coral} />
                  <TextInput
                    autoFocus
                    value={preacherDraft}
                    onChangeText={setPreacherDraft}
                    placeholder="Preacher"
                    placeholderTextColor={color.muted}
                    selectionColor={color.coral}
                    autoCapitalize="words"
                    returnKeyType="done"
                    onSubmitEditing={() => savePreacher(preacherDraft)}
                    style={[chipText, { width: 150, paddingVertical: 0 }]}
                  />
                </View>
              ) : (
                <MetaChip label={note.minister_name ? `Preacher: ${note.minister_name}` : "Add preacher"} onPress={editPreacher}>
                  <Mic size={16} color={note.minister_name ? color.coral : color.grey} />
                  <T size={14} weight="medium" tone={note.minister_name ? color.text : color.grey} lines={1} style={{ maxWidth: 114 }}>{note.minister_name || "Add preacher"}</T>
                </MetaChip>
              )}
            </View>
            <View ref={seriesChip as never} collapsable={false}>
              <MetaChip label={note.series ? `Series: ${note.series.title}` : "Choose a series"} onPress={() => openMenu("series")} active={menu?.kind === "series"}>
                <T size={14} weight="medium" tone={note.series ? color.text : color.grey} lines={1} style={{ maxWidth: 88 }}>{note.series?.title ?? "Series"}</T>
                <ChevronDown size={14} color={color.grey} />
              </MetaChip>
            </View>
            <MetaChip square label={note.location ? `Location: ${note.location}` : "Add location"} active={!!note.location} onPress={() => setSheet("location")}>
              <MapPin size={16} color={note.location ? color.coral : color.grey} />
            </MetaChip>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14, marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }} keyboardShouldPersistTaps="handled">
            <Chip dark icon={<BookOpen size={16} color={color.onInverse} />}>
              <TextInput
                value={passage}
                onChangeText={setPassage}
                onEndEditing={() => {
                  const ref = passage.trim() ? parseSingleRef(passage) : null;
                  if (passage.trim() && !ref) return Alert.alert("Couldn't read that passage", "Try something like Romans 8:28.");
                  const key = ref ? refKey(ref) : null;
                  setPassage(key ? passageLabel(key) ?? passage : "");
                  if (key !== note.primary_scripture) editField({ primary_scripture: key });
                }}
                placeholder="Passage"
                placeholderTextColor="#9aa1a9"
                autoCapitalize="words"
                style={[chipInput, { color: color.onInverse }]}
              />
            </Chip>
            <Chip icon={<Tag size={16} color={color.study} />}>
              <TextInput value={note.study_topic ?? ""} onChangeText={(v) => editField({ study_topic: v || null })} placeholder="Theme" placeholderTextColor={color.faint} style={chipInput} />
            </Chip>
          </ScrollView>
        )}

        <View style={{ height: 1, backgroundColor: color.rule, marginTop: 23, marginBottom: rec.isRecording ? 18 : 23 }} />

        {rec.isRecording ? <RecordingBar ms={rec.durationMillis} levels={levels} onStop={stopRecording} /> : null}

        {editable ? (
          <View style={{ minHeight: 200 }}>
            {/* The editor takes a few seconds to start, so show the text meanwhile. */}
            {!isReady ? <RichText doc={body} /> : null}
            <View style={isReady ? null : { position: "absolute", left: 0, right: 0, top: 0, opacity: 0 }}>
              <BodyEditor editor={editor} onRef={(key) => { editor.blur(); setTray(null); setPreview(key); }} />
            </View>
          </View>
        ) : null}

        {sermon && !focused && !tray ? (
          <View style={{ gap: 12, marginTop: 24 }}>
            {card ? <RecordingCardView card={card} playing={playback.playing} onPlay={play} onRetry={() => finish(card.uri, card.ms, card.id)} /> : null}
            {editable && online ? <SummaryCard text={() => docText(lastDoc.current)} onAdd={(b) => edit(cmd.append([{ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Summary" }] }, { type: "bulletList", content: b.map((t) => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: t }] }] })) }]))} /> : null}
          </View>
        ) : null}
      </ScrollView>

      {showToolbar ? (
        <EditorToolbar
          editor={editor}
          tray={tray}
          onTray={setTray}
          recording={rec.isRecording}
          onMic={() => (rec.isRecording ? stopRecording() : startRecording())}
          onPhoto={() => { editor.blur(); setTray(null); setSheet("photo"); }}
          onDismiss={dismiss}
        />
      ) : null}
      {tray === "format" ? <FormatTray editor={editor} height={keyboard} /> : null}
      {tray === "scripture" ? <ScriptureTray editor={editor} height={keyboard} recent={recent} onDone={() => setTray(null)} /> : null}

      {/* Dropdowns under the preacher and series chips. */}
      <ShareGroupSheet noteId={note.id} visible={sheet === "share"} onClose={() => setSheet(null)} />
      <Popover anchor={menu?.kind === "preacher" ? menu.anchor : null} width={280} onClose={() => savePreacher(preacherDraft)}>
        {matches.length ? <View style={{ paddingLeft: 14, paddingTop: 6, paddingBottom: 4 }}><T size={11} weight="semibold" tone={color.muted}>RECENT</T></View> : null}
        {matches.map((p) => <MenuRow key={p} label={p} icon={<User size={16} color={color.grey} />} onPress={() => savePreacher(p)} />)}
        {matches.length && typed ? <MenuSep /> : null}
        {typed ? <MenuRow label={`Use “${typed}”`} weight="medium" tone={color.coral} icon={<Plus size={16} color={color.coral} />} onPress={() => savePreacher(typed)} /> : null}
        {!matches.length && !typed ? <MenuRow label="Type the preacher's name" tone={color.muted} /> : null}
      </Popover>
      <Popover anchor={menu?.kind === "series" ? menu.anchor : null} width={220} onClose={() => setMenu(null)}>
        <MenuRow label="No series" onPress={() => pickSeries(null)} right={!note.series ? <Check size={16} color={color.coral} /> : null} />
        <ScrollView style={{ maxHeight: 220 }} keyboardShouldPersistTaps="handled">
          {series.map((s) => {
            const on = s.id === note.series?.id;
            return <MenuRow key={s.id} label={s.title} weight={on ? "medium" : "regular"} onPress={() => pickSeries(s)} right={on ? <Check size={16} color={color.coral} /> : null} />;
          })}
        </ScrollView>
        <MenuSep />
        {newSeries === null ? (
          <MenuRow label="New series" tone={color.coral} icon={<Plus size={16} color={color.coral} />} onPress={() => setNewSeries("")} />
        ) : (
          <View style={{ height: 52, paddingLeft: 14, paddingRight: 6, flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TextInput
              autoFocus
              value={newSeries}
              onChangeText={setNewSeries}
              placeholder="Series name"
              placeholderTextColor={color.muted}
              selectionColor={color.coral}
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={addSeries}
              style={{ flex: 1, fontFamily: font.regular, fontSize: 15, color: color.text, letterSpacing: track(15), paddingVertical: 0 }}
            />
            <Pressable accessibilityRole="button" disabled={!newSeries.trim()} onPress={addSeries} style={{ height: 36, borderRadius: 18, paddingHorizontal: 16, justifyContent: "center", backgroundColor: color.coral, opacity: newSeries.trim() ? 1 : 0.5 }}>
              <T size={14} weight="medium" tone="#fff">Add</T>
            </Pressable>
          </View>
        )}
      </Popover>

      <DetailsSheet
        visible={sheet === "details"}
        onClose={() => setSheet(null)}
        preacher={note.minister_name}
        series={note.series?.title ?? null}
        location={note.location}
        date={note.note_date}
        onPreacher={() => { setSheet(null); setTimeout(editPreacher, 280); }}
        onSeries={() => { setSheet(null); setTimeout(() => openMenu("series"), 280); }}
        // iOS can't present a sheet while another is still closing: wait for Details to finish.
        onLocation={() => { setSheet(null); setTimeout(() => setSheet("location"), 280); }}
        onDate={(note_date) => editField({ note_date })}
      />
      <LocationSheet visible={sheet === "location"} onClose={() => setSheet(null)} onPick={(location) => { setSheet(null); if (location !== note.location) editField({ location }); }} />
      <PhotoSheet visible={sheet === "photo"} onClose={() => setSheet(null)} onText={(text) => { setSheet(null); edit(cmd.insert(paragraphs(text))); }} />
      <PreviewSheet
        refKey={preview}
        noteId={note.id}
        onClose={() => setPreview(null)}
        onInsert={(p) => {
          setPreview(null);
          edit(cmd.after([{ type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: `${p.text.replace(/\[\d+\]\s*/g, "").trim()} — ${p.reference} (${p.abbreviation})` }] }] }]));
        }}
      />
    </EditorKeyboardAvoidingView>
  );
}
