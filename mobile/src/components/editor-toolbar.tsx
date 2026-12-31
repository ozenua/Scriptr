import { useBridgeState, type EditorBridge } from "@10play/tentap-editor";
import { BOOKS } from "@shared/scripture/books";
import { formatRef, parseSingleRef } from "@shared/scripture/parse";
import {
  Book, ChevronDown, Eraser, Image as ImageIcon, Link, List, ListChecks, ListOrdered, Mic, Quote, Search, type LucideIcon,
} from "lucide-react-native";
import { useRef, useState, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Caption } from "~/components/sheet";
import { T } from "~/components/ui";
import { cmd, run } from "~/lib/editor-commands";
import { color, font, track } from "~/theme";

// The editor's state (isBoldActive, headingLevel…) is added by TenTap's bridges at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type State = any;

export type Tray = "format" | "scripture" | null;

function Tool({ icon: Icon, label, active, onPress }: { icon: LucideIcon; label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} onPress={onPress} hitSlop={10}>
      <Icon size={21} color={active ? color.coral : color.icon} strokeWidth={1.6} />
    </Pressable>
  );
}

/**
 * Figma editor toolbar (52pt, white, hairline on top): Aa for the format tray,
 * checklist, insert scripture, photo, record; the round button on the right
 * puts the keyboard or tray away.
 */
export function EditorToolbar({ editor, tray, onTray, recording, onMic, onPhoto, onDismiss }: {
  editor: EditorBridge; tray: Tray; onTray: (t: Tray) => void; recording: boolean; onMic: () => void; onPhoto: () => void; onDismiss: () => void;
}) {
  const s = useBridgeState(editor) as State;
  const toggle = (t: Exclude<Tray, null>) => {
    if (tray === t) {
      onTray(null);
      editor.focus();
    } else {
      editor.blur();
      onTray(t);
    }
  };
  return (
    <View style={{ height: 52, backgroundColor: color.surface, borderTopWidth: 1, borderTopColor: color.hairline, paddingHorizontal: 24, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 26 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Text formatting" accessibilityState={{ selected: tray === "format" }} onPress={() => toggle("format")} hitSlop={10}>
          <T size={19} weight="medium" tone={tray === "format" ? color.coral : color.icon}>Aa</T>
        </Pressable>
        <Tool icon={ListChecks} label="Checklist" active={s.isTaskListActive} onPress={() => (tray ? run(editor, cmd.tasks) : editor.toggleTaskList())} />
        <Tool icon={Book} label="Insert scripture" active={tray === "scripture"} onPress={() => toggle("scripture")} />
        <Tool icon={ImageIcon} label="Add a photo" onPress={onPhoto} />
        <Tool icon={Mic} label={recording ? "Stop recording" : "Record"} active={recording} onPress={onMic} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Hide keyboard" onPress={onDismiss} hitSlop={8} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color.tray, alignItems: "center", justifyContent: "center" }}>
        <ChevronDown size={16} color={color.icon} />
      </Pressable>
    </View>
  );
}

/* ---------- format tray ---------- */

function Group({ children }: { children: ReactNode }) {
  return <View style={{ height: 46, borderRadius: 14, backgroundColor: color.segTrack, padding: 3, gap: 3, flexDirection: "row" }}>{children}</View>;
}

function Seg({ label, active, onPress, children }: { label: string; active?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1, borderRadius: 11, alignItems: "center", justifyContent: "center",
        backgroundColor: active ? color.surface : pressed ? "#ececec" : "transparent",
        ...(active ? { shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } } : {}),
      })}
    >
      {children}
    </Pressable>
  );
}

const glyph = { fontSize: 17, color: color.icon, letterSpacing: track(17) } as const;

/** The grey tray that takes the keyboard's place when Aa is on: paragraph style, emphasis, lists and marks. */
export function FormatTray({ editor, height }: { editor: EditorBridge; height: number }) {
  const s = useBridgeState(editor) as State;
  const level = s.headingLevel as number | undefined;
  const go = (chain: string) => run(editor, chain);
  const link = () =>
    Alert.prompt("Link", "Paste a web address. Leave it empty to remove the link.", [
      { text: "Cancel", style: "cancel" },
      { text: "Save", onPress: (v?: string) => go(cmd.link((v ?? "").trim())) },
    ], "plain-text", "https://");
  const styles: [string, 1 | 2 | 3 | 0][] = [["Title", 1], ["Heading", 2], ["Subheading", 3], ["Body", 0]];
  return (
    <View style={{ height, backgroundColor: color.tray, paddingTop: 12, paddingHorizontal: 16, gap: 14 }}>
      <View style={{ alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: color.trayGrabber }} />
      <Group>
        {styles.map(([label, l]) => (
          <Seg key={label} label={label} active={l ? level === l : !level} onPress={() => go(l ? cmd.heading(l) : cmd.body)}>
            <T size={14} weight="medium" tone={color.icon}>{label}</T>
          </Seg>
        ))}
      </Group>
      <Group>
        <Seg label="Bold" active={s.isBoldActive} onPress={() => go(cmd.bold)}><T size={17} weight="semibold" tone={color.icon}>B</T></Seg>
        <Seg label="Italic" active={s.isItalicActive} onPress={() => go(cmd.italic)}><T size={17} weight="medium" tone={color.icon} style={{ fontStyle: "italic" }}>I</T></Seg>
        <Seg label="Underline" active={s.isUnderlineActive} onPress={() => go(cmd.underline)}><T size={17} weight="semibold" tone={color.icon} style={{ textDecorationLine: "underline" }}>U</T></Seg>
        <Seg label="Strikethrough" active={s.isStrikeActive} onPress={() => go(cmd.strike)}><T size={17} weight="semibold" tone={color.icon} style={[glyph, { textDecorationLine: "line-through" }]}>S</T></Seg>
      </Group>
      <Group>
        <Seg label="Bulleted list" active={s.isBulletListActive} onPress={() => go(cmd.bullet)}><List size={19} color={color.icon} strokeWidth={1.6} /></Seg>
        <Seg label="Numbered list" active={s.isOrderedListActive} onPress={() => go(cmd.ordered)}><ListOrdered size={19} color={color.icon} strokeWidth={1.6} /></Seg>
        <Seg label="Checklist" active={s.isTaskListActive} onPress={() => go(cmd.tasks)}><ListChecks size={19} color={color.icon} strokeWidth={1.6} /></Seg>
        <Seg label="Quote" active={s.isBlockquoteActive} onPress={() => go(cmd.quote)}><Quote size={19} color={color.icon} strokeWidth={1.6} /></Seg>
        <Seg label="Clear formatting" onPress={() => go(cmd.clear)}><Eraser size={19} color={color.icon} strokeWidth={1.6} /></Seg>
        <Seg label="Link" active={s.isLinkActive} onPress={link}><Link size={19} color={color.icon} strokeWidth={1.6} /></Seg>
      </Group>
    </View>
  );
}

/* ---------- insert scripture tray ---------- */

const ROWS = Array.from({ length: Math.ceil(BOOKS.length / 3) }, (_, i) => BOOKS.slice(i * 3, i * 3 + 3));

/** Search a reference, or pick a recent one or a book, and it's typed into the note at the cursor. */
export function ScriptureTray({ editor, height, recent, onDone }: { editor: EditorBridge; height: number; recent: string[]; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const input = useRef<{ focus(): void } | null>(null);
  const ref = q.trim() ? parseSingleRef(q) : null;
  const insert = (label: string) => {
    run(editor, cmd.word(label));
    setQ("");
  };
  return (
    <View style={{ height, backgroundColor: color.tray, paddingTop: 12, paddingHorizontal: 16, gap: 10 }}>
      <View style={{ alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: color.trayGrabber }} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <T size={17} weight="semibold">Insert scripture</T>
        <Pressable accessibilityRole="button" onPress={onDone} hitSlop={10}><T size={15} weight="medium" tone={color.coral}>Done</T></Pressable>
      </View>
      <View style={{ height: 46, borderRadius: 14, backgroundColor: color.surface, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Search size={17} color={color.muted} />
        <TextInput
          ref={input as never}
          value={q}
          onChangeText={setQ}
          placeholder="Rom 8:28, Hebrews 11, Psalm 23…"
          placeholderTextColor={color.muted}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={() => (ref ? insert(formatRef(ref)) : undefined)}
          style={{ flex: 1, fontFamily: font.regular, fontSize: 15, color: color.text, letterSpacing: track(15), paddingVertical: 0 }}
        />
        {ref ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Insert ${formatRef(ref)}`} onPress={() => insert(formatRef(ref))} style={{ backgroundColor: color.coral, borderRadius: 16, height: 32, paddingHorizontal: 12, justifyContent: "center" }}>
            <T size={14} weight="medium" tone="#fff">Insert</T>
          </Pressable>
        ) : null}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: insets.bottom + 12 }}>
        {recent.length ? (
          <>
            <Caption>RECENT</Caption>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
              {recent.map((label) => (
                <Pressable key={label} accessibilityRole="button" onPress={() => insert(label)} style={({ pressed }) => ({ height: 34, borderRadius: 32, paddingHorizontal: 14, justifyContent: "center", backgroundColor: color.surface, opacity: pressed ? 0.6 : 1 })}>
                  <T size={14} weight="medium" tone={color.text}>{label}</T>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}
        <Caption>ALL BOOKS</Caption>
        <View style={{ gap: 8 }}>
          {ROWS.map((row) => (
            <View key={row[0].id} style={{ flexDirection: "row", gap: 8 }}>
              {row.map((b) => (
                <Pressable key={b.id} accessibilityRole="button" onPress={() => { setQ(`${b.name} `); input.current?.focus(); }} style={({ pressed }) => ({ flex: 1, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: color.surface, opacity: pressed ? 0.6 : 1 })}>
                  <T size={14} tone={color.text} lines={1}>{b.name}</T>
                </Pressable>
              ))}
              {row.length < 3 ? Array.from({ length: 3 - row.length }, (_, i) => <View key={i} style={{ flex: 1 }} />) : null}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
