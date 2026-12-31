import { Check, Users } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Avatar, ErrorLine, SheetHead } from "~/components/community";
import { Sheet } from "~/components/sheet";
import { T } from "~/components/ui";
import { noteSharing, shareNote, unshareNote } from "~/lib/community";
import { color } from "~/theme";

/** Note › Share with a group: one tap shares or unshares this note to each group you're in. */
export function ShareGroupSheet({ noteId, visible, onClose }: { noteId: string; visible: boolean; onClose: () => void }) {
  const [groups, setGroups] = useState<{ id: string; name: string; shared: boolean }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setErr(null);
    noteSharing(noteId).then(setGroups).catch((e) => setErr(e instanceof Error ? e.message : "Couldn't load your groups."));
  }, [visible, noteId]);
  const toggle = async (g: { id: string; shared: boolean }) => {
    setBusy(g.id); setErr(null);
    try {
      await (g.shared ? unshareNote(g.id, noteId) : shareNote(g.id, noteId));
      setGroups((list) => list?.map((x) => (x.id === g.id ? { ...x, shared: !x.shared } : x)) ?? null);
    } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't change sharing."); } finally { setBusy(null); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} gap={16}>
      <SheetHead title="Share with a group" onClose={onClose} />
      <T size={13} tone={color.secondary} style={{ lineHeight: 19 }}>Members of the group can read this note. You can unshare it at any time; it always stays yours.</T>
      {!groups && !err ? <ActivityIndicator color={color.secondary} /> : null}
      {groups && !groups.length ? (
        <View style={{ alignItems: "center", gap: 8, paddingVertical: 12 }}>
          <Users size={22} color={color.grey} />
          <T size={14} tone={color.secondary} style={{ textAlign: "center" }}>You're not in any groups yet. Create or join one in Community.</T>
        </View>
      ) : null}
      {groups?.map((g) => (
        <Pressable key={g.id} accessibilityRole="checkbox" accessibilityState={{ checked: g.shared }} disabled={busy === g.id} onPress={() => toggle(g)} style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: color.field, borderRadius: 16, padding: 14 }}>
          <Avatar id={g.id} name={g.name} size={36} />
          <View style={{ flex: 1 }}>
            <T size={15} weight="medium" lines={1}>{g.name}</T>
            <T size={12} tone={color.grey}>{g.shared ? "Shared" : "Not shared"}</T>
          </View>
          {busy === g.id ? <ActivityIndicator color={color.secondary} /> : (
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: g.shared ? color.coral : "transparent", borderWidth: g.shared ? 0 : 1.5, borderColor: color.grabber, alignItems: "center", justifyContent: "center" }}>
              {g.shared ? <Check size={14} color="#fff" /> : null}
            </View>
          )}
        </Pressable>
      ))}
      <ErrorLine text={err} />
    </Sheet>
  );
}
