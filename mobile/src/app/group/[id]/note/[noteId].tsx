import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, Lock, MoreHorizontal } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import type { TiptapDoc } from "@shared/types";
import { RichText } from "~/components/rich-text";
import { confirmBlock, ReportSheet } from "~/components/safety";
import { Screen } from "~/components/screen";
import { Loading, T } from "~/components/ui";
import { cached } from "~/lib/cache";
import { type ReportTarget, unshareNote } from "~/lib/community";
import { supabase } from "~/lib/supabase";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

interface Shared {
  note_id: string; title: string; note_type: "sermon" | "study"; note_date: string; minister_name: string | null; location: string | null;
  study_topic: string | null; content: TiptapDoc; author_id: string; author_name: string; shared_at: string; is_mine: boolean;
}

async function load(groupId: string, noteId: string) {
  return cached(`group-note:${groupId}:${noteId}`, async () => {
    const [{ data, error }, { data: group }] = await Promise.all([
      supabase.rpc("group_note", { g: groupId, n: noteId }),
      supabase.from("groups").select("name").eq("id", groupId).maybeSingle(),
    ]);
    if (error) throw new Error(error.message);
    const n = (data as Shared[] | null)?.[0];
    return n && group ? { n, group: group.name as string } : null;
  });
}

const fmt = (d: string) => new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

export default function SharedNote() {
  const { id, noteId } = useLocalSearchParams<{ id: string; noteId: string }>();
  const router = useRouter();
  const { data, error } = useLoad(() => load(id, noteId), [id, noteId]);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const n = data?.n;
  const meta = n ? [n.note_type === "sermon" ? "Sermon" : "Study", fmt(n.note_date), n.minister_name, n.location, n.study_topic].filter(Boolean).join(" · ") : "";
  const unshare = () => Alert.alert("Unshare this note?", `It disappears from ${data?.group}. It stays in your notes.`, [{ text: "Cancel", style: "cancel" }, {
    text: "Unshare", style: "destructive", onPress: async () => { try { await unshareNote(id, noteId); router.back(); } catch (e) { Alert.alert("Couldn't unshare", e instanceof Error ? e.message : ""); } },
  }]);
  const more = () => {
    if (!n) return;
    Alert.alert(n.title || "Shared note", undefined, [
      { text: "Report note", onPress: () => setReport({ kind: "note", id: n.note_id, group: id, name: n.title || "this note" }) },
      { text: `Block ${n.author_name}`, style: "destructive", onPress: () => confirmBlock(n.author_id, n.author_name, () => router.back()) },
      { text: "Cancel", style: "cancel" },
    ]);
  };
  return (
    <Screen tabBar={false}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color.surface, alignItems: "center", justifyContent: "center" }}>
          <ChevronLeft size={20} color={color.ink} />
        </Pressable>
        <View style={{ flex: 1 }} />
        {n && !n.is_mine ? (
          <Pressable accessibilityRole="button" accessibilityLabel="More options" onPress={more} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color.surface, alignItems: "center", justifyContent: "center" }}>
            <MoreHorizontal size={20} color={color.ink} />
          </Pressable>
        ) : null}
      </View>
      {!data && !error ? <Loading /> : null}
      {error ? <T tone={color.danger}>{error}</T> : null}
      {data === null ? <T tone={color.secondary}>This note isn't shared here any more.</T> : null}
      {n ? (
        <View style={{ gap: 14 }}>
          <T size={13} tone={color.secondary}>{meta}</T>
          <T size={28} weight="bold">{n.title || "Untitled"}</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: color.surface, borderRadius: 14, padding: 14 }}>
            <Lock size={15} color={color.secondary} />
            <T size={13} tone={color.secondary} style={{ flex: 1, lineHeight: 19 }}>
              {n.is_mine ? `You shared this with ${data?.group} on ${fmt(n.shared_at)}.` : `${n.author_name} shared this with ${data?.group}. Only members can read it.`}
            </T>
            {n.is_mine ? <Pressable onPress={unshare} hitSlop={8}><T size={13} weight="semibold" tone={color.accent}>Unshare</T></Pressable> : null}
          </View>
          <RichText doc={n.content} />
        </View>
      ) : null}
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}
