import { router, useLocalSearchParams } from "expo-router";
import { BookOpen, ChevronLeft, ChevronRight, Layers, X } from "lucide-react-native";
import { Fragment, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { plural } from "@shared/format";
import { noteTitle } from "~/components/note-card";
import { Card, Divider, T } from "~/components/ui";
import { marked, searchAll, type SearchNote, type SearchPassage, type SearchSeries } from "~/lib/library";
import { passageLabel } from "~/lib/notes";
import { color, font, track } from "~/theme";

type Results = { passages: SearchPassage[]; notes: SearchNote[]; series: SearchSeries[] };

function Heading({ children }: { children: string }) {
  return <T size={11} weight="medium" tone={color.muted} style={{ marginTop: 22, marginBottom: 10, letterSpacing: 0.4 }}>{children}</T>;
}

/** A snippet with the matched words in semibold. */
function Snippet({ text }: { text: string }) {
  return (
    <Text numberOfLines={1} style={{ fontFamily: font.regular, fontSize: 15, color: color.body, letterSpacing: track(15) }}>
      {marked(text).map(([part, hit], i) => (
        <Text key={i} style={hit ? { fontFamily: font.semibold, color: color.text } : undefined}>{part}</Text>
      ))}
    </Text>
  );
}

/** Figma "MY NOTES / search": results split into Passages, Notes and Series. */
export default function Search() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? "");
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<{ focus(): void } | null>(null);
  const seq = useRef(0);

  // Search as you type, a moment after the last key.
  useEffect(() => {
    const query = q.trim();
    const n = ++seq.current;
    if (!query) {
      setResults(null);
      setBusy(false);
      return;
    }
    setBusy(true);
    const t = setTimeout(() => {
      searchAll(query)
        .then((r) => n === seq.current && (setResults(r), setError(null)))
        .catch((e) => n === seq.current && setError(e instanceof Error ? e.message : "Search failed."))
        .finally(() => n === seq.current && setBusy(false));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const empty = results && !results.passages.length && !results.notes.length && !results.series.length;

  return (
    <View style={{ flex: 1, backgroundColor: color.page, paddingTop: insets.top + 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20 }}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", height: 48, borderRadius: 16, backgroundColor: color.surface, paddingLeft: 8, paddingRight: 10, gap: 6 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
            <ChevronLeft size={22} color={color.ink} />
          </Pressable>
          <TextInput
            ref={input as never}
            value={q}
            onChangeText={setQ}
            autoFocus={!params.q}
            placeholder="Search notes, passages, series"
            placeholderTextColor={color.muted}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            selectionColor={color.coral}
            accessibilityLabel="Search"
            maxFontSizeMultiplier={1.4}
            style={{ flex: 1, alignSelf: "stretch", fontFamily: font.medium, fontSize: 16, color: color.text, paddingVertical: 0 }}
          />
          {busy ? <ActivityIndicator size="small" color={color.muted} /> : q ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8} onPress={() => { setQ(""); input.current?.focus(); }}>
              <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: color.muted, alignItems: "center", justifyContent: "center" }}>
                <X size={12} color="#fff" strokeWidth={2.5} />
              </View>
            </Pressable>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
          <T size={16} tone={color.secondary}>Cancel</T>
        </Pressable>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" onScrollBeginDrag={Keyboard.dismiss} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}>
        {error ? <T size={14} tone={color.danger} style={{ marginTop: 20 }}>{error}</T> : null}
        {!q.trim() ? (
          <T size={14} tone={color.muted} style={{ marginTop: 24, textAlign: "center", lineHeight: 21 }}>
            Search by words, a speaker, a series, or a passage like “Romans 8:28”.
          </T>
        ) : null}
        {empty && !busy ? <T size={15} tone={color.secondary} style={{ marginTop: 28, textAlign: "center" }}>Nothing matches “{q.trim()}”.</T> : null}

        {results?.passages.length ? (
          <>
            <Heading>PASSAGES</Heading>
            <Card>
              {results.passages.map((p, i) => (
                <Fragment key={p.key}>
                  {i ? <Divider /> : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setQ(p.label)}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: pressed ? color.sunken : color.surface })}
                  >
                    <BookOpen size={20} color={color.study} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={16} weight="medium" tone={color.text}>{p.label}</T>
                      <T size={12} tone={color.muted}>{p.count === 1 ? "1 note mentions it" : `${p.count} notes mention it`}</T>
                    </View>
                    <ChevronRight size={16} color={color.muted} />
                  </Pressable>
                </Fragment>
              ))}
            </Card>
          </>
        ) : null}

        {results?.notes.length ? (
          <>
            <Heading>NOTES</Heading>
            <View style={{ gap: 12 }}>
              {results.notes.map((n) => (
                <Pressable key={n.id} accessibilityRole="button" onPress={() => router.push(`/note/${n.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
                  <Card style={{ padding: 16, gap: 8 }}>
                    <T size={16} weight="semibold" tone={color.text} lines={1}>{noteTitle(n)}</T>
                    <T size={13} tone={color.muted} lines={1}>{n.note_type === "sermon" ? n.minister_name || "Sermon" : passageLabel(n.primary_scripture) || "Bible study"}</T>
                    {n.snippet ? <Snippet text={n.snippet} /> : null}
                  </Card>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {results?.series.length ? (
          <>
            <Heading>SERIES</Heading>
            <Card>
              {results.series.map((s, i) => (
                <Fragment key={s.id}>
                  {i ? <Divider /> : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push(`/series/${s.id}`)}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 18, backgroundColor: pressed ? color.sunken : color.surface })}
                  >
                    <View style={{ flex: 1, gap: 6 }}>
                      <T size={16} weight="medium" lines={1}>{s.title}</T>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Layers size={14} color={color.coral} />
                        <T size={14} tone={color.secondary}>{plural(s.count, "Note")}</T>
                      </View>
                    </View>
                    <ChevronRight size={16} color={color.muted} />
                  </Pressable>
                </Fragment>
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
