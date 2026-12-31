import { EditorKeyboardAvoidingView, useBridgeState, useScrollToCaret, type CaretScrollView } from "@10play/tentap-editor";
import { router, useLocalSearchParams } from "expo-router";
import { BookOpen, Layers, MapPin, Mic, Tag } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { parseSingleRef, refKey } from "@shared/scripture/parse";
import type { TiptapDoc } from "@shared/types";
import { BodyEditor, useBodyEditor } from "~/components/body-editor";
import { EditorToolbar } from "~/components/editor-toolbar";
import { RichText } from "~/components/rich-text";
import { BackButton, Empty, Loading, T } from "~/components/ui";
import { ApiError } from "~/lib/api";
import { EMPTY_DOC, sameDoc, unsupportedTypes } from "~/lib/doc";
import { getNote, longDate, passageLabel, saveNote, type FullNote, type SavePatch } from "~/lib/notes";
import { color, font, track } from "~/theme";

type SaveState = "idle" | "saving" | "saved" | "error";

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
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState<FullNote | null>(null);
  const [missing, setMissing] = useState(false);
  const [loads, setLoads] = useState(0);

  const load = useCallback(async () => {
    const n = await getNote(id);
    if (!n) return setMissing(true);
    setNote(n);
    setLoads((c) => c + 1);
  }, [id]);

  useEffect(() => {
    load().catch(() => setMissing(true));
  }, [load]);

  if (missing) return <View style={{ flex: 1, paddingTop: insets.top + 60, padding: 20 }}><Empty title="Note not found" body="It may have been deleted." /></View>;
  if (!note) return <View style={{ flex: 1, paddingTop: insets.top }}><Loading /></View>;
  return <NoteEditor key={loads} initial={note} reload={load} />;
}

function NoteEditor({ initial, reload }: { initial: FullNote; reload: () => Promise<void> }) {
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState(initial);
  const [passage, setPassage] = useState(passageLabel(initial.primary_scripture) ?? "");
  const [state, setState] = useState<SaveState>("idle");
  // React Native 0.88 types ScrollView refs differently from what TenTap declares; the instance has scrollTo.
  const scrollRef = useRef<CaretScrollView>(null);

  const revision = useRef(initial.revision);
  const lastDoc = useRef<TiptapDoc>(initial.content ?? EMPTY_DOC);
  const pending = useRef<SavePatch>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef(false);
  const conflicted = useRef(false);

  const sermon = note.note_type === "sermon";
  const unsupported = unsupportedTypes(initial.content);
  const editable = unsupported.length === 0;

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
      const saved = await saveNote(initial.id, patch, revision.current, force);
      revision.current = saved.revision;
      conflicted.current = false;
      setState("saved");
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

  // Only count body changes once the user has been in the editor, so opening a
  // note never rewrites it, even if the editor normalises the document.
  const touched = useRef(false);
  const editor = useBodyEditor(initial.content ?? EMPTY_DOC, sermon ? "What is the Word saying today?" : "Start your study…", (doc) => {
    if (!touched.current || sameDoc(doc, lastDoc.current)) return;
    lastDoc.current = doc;
    change({ content: doc });
  });
  useScrollToCaret(editor, scrollRef);
  const { isFocused: focused, isReady } = useBridgeState(editor);
  if (focused) touched.current = true;

  // Save straight away when leaving the screen.
  useEffect(() => () => void flush(), [flush]);

  const status = state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Not saved" : "";

  return (
    <EditorKeyboardAvoidingView style={{ flex: 1, backgroundColor: color.surface }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <BackButton onPress={() => { flush(); router.back(); }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <T size={13} tone={state === "error" ? color.danger : color.faint}>{status}</T>
          {!sermon ? (
            <View style={{ backgroundColor: color.studyTint, borderRadius: 999, paddingHorizontal: 12, height: 30, justifyContent: "center" }}>
              <T size={13} weight="medium" tone={color.study}>Study</T>
            </View>
          ) : null}
        </View>
      </View>

      <ScrollView ref={scrollRef as never} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 48 }}>
        <TextInput
          value={note.title}
          onChangeText={(title) => editField({ title })}
          placeholder={sermon ? "Sermon title" : "Study title"}
          placeholderTextColor={color.faint}
          multiline
          scrollEnabled={false}
          style={{ fontFamily: font.bold, fontSize: 28, lineHeight: 34, letterSpacing: track(28), color: color.ink, paddingTop: 8, paddingBottom: 4 }}
        />
        <T size={14} tone={color.faint}>{longDate(note.note_date)}</T>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14, marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }} keyboardShouldPersistTaps="handled">
          {sermon ? (
            <>
              <Chip icon={<Mic size={16} color={color.coral} />}>
                <TextInput value={note.minister_name ?? ""} onChangeText={(v) => editField({ minister_name: v || null })} placeholder="Minister" placeholderTextColor={color.faint} style={chipInput} />
              </Chip>
              {note.series ? (
                <Chip icon={<Layers size={16} color={color.secondary} />}>
                  <T size={15} weight="medium" lines={1}>{note.series.title}</T>
                </Chip>
              ) : null}
              <Chip icon={<MapPin size={16} color={color.secondary} />}>
                <TextInput value={note.location ?? ""} onChangeText={(v) => editField({ location: v || null })} placeholder="Location" placeholderTextColor={color.faint} style={chipInput} />
              </Chip>
            </>
          ) : (
            <>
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
            </>
          )}
        </ScrollView>

        <View style={{ height: 1, backgroundColor: color.hairline, marginTop: 18, marginBottom: 16 }} />

        {editable ? (
          <View style={{ minHeight: 320 }}>
            {/* The editor takes a few seconds to start, so show the text meanwhile. */}
            {!isReady ? <RichText doc={initial.content} /> : null}
            <View style={isReady ? null : { position: "absolute", left: 0, right: 0, top: 0, opacity: 0 }}>
              <BodyEditor editor={editor} />
            </View>
          </View>
        ) : (
          <>
            <View style={{ backgroundColor: color.sunken, borderRadius: 14, padding: 14, marginBottom: 16 }}>
              <T size={14} tone={color.secondary} style={{ lineHeight: 20 }}>
                This note has a code block or divider, which the app can't edit yet, so the body is read-only here. You can still change the title and details, or edit everything on the web.
              </T>
            </View>
            <RichText doc={initial.content} />
          </>
        )}
      </ScrollView>
      {editable ? <EditorToolbar editor={editor} /> : null}
    </EditorKeyboardAvoidingView>
  );
}
