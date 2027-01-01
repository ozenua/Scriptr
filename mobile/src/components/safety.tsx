import { useEffect, useState } from "react";
import { Alert, View } from "react-native";
import { ChoiceChip, ErrorLine, Field, SheetButton, SheetHead } from "~/components/community";
import { Sheet } from "~/components/sheet";
import { T } from "~/components/ui";
import { blockUser, firstName, REPORT_REASONS, reportContent, type ReportReason, type ReportTarget } from "~/lib/community";
import { color } from "~/theme";

const WHAT = { note: "this note", person: "this person", group: "this group" } as const;

/** Report a shared note, a person or a group. Reports are reviewed within 24 hours. */
export function ReportSheet({ target, onClose }: { target: ReportTarget | null; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  useEffect(() => { if (target) { setReason(null); setDetails(""); setErr(null); setSent(false); } }, [target]);

  const send = async () => {
    if (!target || !reason) return;
    setBusy(true); setErr(null);
    try { await reportContent(target, reason, details); setSent(true); } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't send the report."); } finally { setBusy(false); }
  };
  return (
    <Sheet visible={!!target} onClose={onClose} gap={14}>
      <SheetHead title={sent ? "Thanks for telling us" : `Report ${target ? WHAT[target.kind] : ""}`} onClose={onClose} />
      {sent ? (
        <>
          <T size={14} tone={color.secondary} style={{ lineHeight: 21 }}>
            We review every report within 24 hours and remove content or people that break the rules. {target?.name ? `${target.kind === "person" ? firstName(target.name) : target.name} won't be told who reported it.` : ""}
          </T>
          <SheetButton label="Done" onPress={onClose} />
        </>
      ) : (
        <>
          <T size={14} tone={color.secondary}>What's wrong with {target?.kind === "person" ? firstName(target.name) : WHAT[target?.kind ?? "note"]}?</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {REPORT_REASONS.map((r) => <ChoiceChip key={r.key} label={r.label} selected={reason === r.key} onPress={() => setReason(r.key)} />)}
          </View>
          <Field placeholder="Anything else we should know? (optional)" value={details} onChangeText={setDetails} maxLength={500} multiline />
          <ErrorLine text={err} />
          <SheetButton label="Send report" onPress={send} busy={busy} disabled={!reason} />
        </>
      )}
    </Sheet>
  );
}

/** Ask, then block. `after` runs once they're blocked (e.g. go back, refresh). */
export function confirmBlock(id: string, name: string, after?: () => void) {
  const first = firstName(name);
  Alert.alert(`Block ${first}?`, `${first} won't be able to add you as a friend or send you encouragements, and you won't see notes they share in groups. They aren't told. You can unblock in Settings.`, [
    { text: "Cancel", style: "cancel" },
    { text: "Block", style: "destructive", onPress: async () => { try { await blockUser(id); after?.(); } catch (e) { Alert.alert("Couldn't block", e instanceof Error ? e.message : ""); } } },
  ]);
}
