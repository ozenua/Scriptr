import { router } from "expo-router";
import { BookOpen, Mic, Star } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { plural } from "@shared/format";
import { passageLabel, type NoteCard as Data } from "~/lib/notes";
import { color } from "~/theme";
import { Chip, T } from "./ui";

export function noteTitle(n: { title: string; note_type: string }) {
  return n.title.trim() || (n.note_type === "sermon" ? "Untitled sermon" : "Untitled study");
}

/** The coral Summary chip: only the icon and this chip carry colour on a card. */
export function SummaryChip() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 26, borderRadius: 999, paddingLeft: 8, paddingRight: 10, backgroundColor: color.accentSoft }}>
      <Star size={12} color={color.coral} />
      <T size={12} weight="medium" tone={color.coral}>Summary</T>
    </View>
  );
}

/**
 * One note inside a white card (Figma: note card). Sermons show the speaker behind a coral
 * mic; studies show the passage behind a purple book. Chips: series or topic, verse count,
 * and Summary when the AI has run.
 */
export function NoteRow({ note, chips = true, summary = note.summary, onLongPress, lines = 1 }: {
  note: Data; chips?: boolean; summary?: boolean; onLongPress?: () => void; lines?: number;
}) {
  const sermon = note.note_type === "sermon";
  const meta = sermon ? note.minister_name || "Sermon" : passageLabel(note.primary_scripture) || "Bible study";
  const list = chips
    ? [
        ...(sermon && note.series ? [note.series.title] : []),
        ...(!sermon && note.study_topic ? [note.study_topic] : []),
        ...(note.scriptureCount ? [plural(note.scriptureCount, "verse")] : []),
      ]
    : [];
  return (
    <Pressable
      onPress={() => router.push(`/note/${note.id}`)}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityHint={onLongPress ? "Long press for more actions" : undefined}
      style={({ pressed }) => ({ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 16, gap: 8, backgroundColor: pressed ? color.sunken : color.surface })}
    >
      <T size={16} weight="semibold" lines={1}>{noteTitle(note)}</T>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {sermon ? <Mic size={15} color={color.coral} /> : <BookOpen size={15} color={color.study} />}
        <T size={14} tone={color.secondary} lines={1}>{meta}</T>
      </View>
      {note.snippet ? <T size={15} tone={color.body} lines={lines}>{note.snippet}</T> : null}
      {list.length || summary ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: chips ? 2 : 8 }}>
          {list.map((c) => <Chip key={c} label={c} />)}
          {summary ? <SummaryChip /> : null}
        </View>
      ) : null}
    </Pressable>
  );
}
