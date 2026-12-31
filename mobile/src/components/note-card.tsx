import { router } from "expo-router";
import { BookOpen, Mic, Star } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { plural } from "@shared/format";
import { passageLabel, type NoteCard as Data } from "~/lib/notes";
import { color } from "~/theme";
import { Chip, T } from "./ui";

/** One note row inside a white group card (Figma: note card). */
export function NoteRow({ note, chips = true, summary = false }: { note: Data; chips?: boolean; summary?: boolean }) {
  const sermon = note.note_type === "sermon";
  const meta = sermon ? note.minister_name || "Sermon" : passageLabel(note.primary_scripture) || "Bible study";
  const list = chips
    ? [...(note.series ? [note.series.title] : []), ...(note.scriptureCount ? [plural(note.scriptureCount, "verse")] : [])]
    : [];
  return (
    <Pressable
      onPress={() => router.push(`/note/${note.id}`)}
      accessibilityRole="button"
      style={({ pressed }) => ({ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 16, gap: 8, backgroundColor: pressed ? color.sunken : color.surface })}
    >
      <T size={16} weight="semibold" lines={1}>{note.title.trim() || (sermon ? "Untitled sermon" : "Untitled study")}</T>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {sermon ? <Mic size={15} color={color.coral} /> : <BookOpen size={15} color={color.study} />}
        <T size={14} tone={color.secondary} lines={1}>{meta}</T>
      </View>
      {note.snippet ? <T size={15} tone={color.body} lines={1}>{note.snippet}</T> : null}
      {summary ? (
        <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, height: 26, borderRadius: 999, paddingLeft: 8, paddingRight: 10, marginTop: 8, backgroundColor: color.accentSoft }}>
          <Star size={13} color={color.accent} />
          <T size={12} weight="medium" tone={color.accent}>Summary</T>
        </View>
      ) : null}
      {list.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
          {list.map((c) => <Chip key={c} label={c} />)}
        </View>
      ) : null}
    </Pressable>
  );
}
