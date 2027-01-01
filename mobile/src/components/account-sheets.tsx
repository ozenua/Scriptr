import { Alert } from "react-native";
import { useState } from "react";
import { ErrorLine, Field, SheetButton, SheetHead } from "~/components/community";
import { Sheet } from "~/components/sheet";
import { T } from "~/components/ui";
import { changePassword, deleteAccount } from "~/lib/settings";
import { color } from "~/theme";

/** Account sheets shared by Settings and Edit profile. */
export function PasswordSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reset = () => { setCur(""); setNext(""); setAgain(""); setErr(null); };
  const save = async () => {
    setBusy(true); setErr(null);
    try { await changePassword(cur, next, again); reset(); onClose(); Alert.alert("Password changed", "Use the new one next time you sign in."); }
    catch (e) { setErr(e instanceof Error ? e.message : "Couldn't change it."); } finally { setBusy(false); }
  };
  return (
    <Sheet visible={visible} onClose={() => { reset(); onClose(); }} gap={16}>
      <SheetHead title="Change password" onClose={() => { reset(); onClose(); }} />
      <Field label="Current password" value={cur} onChangeText={setCur} secureTextEntry autoCapitalize="none" textContentType="password" />
      <Field label="New password" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" textContentType="newPassword" placeholder="At least 8 characters" />
      <Field label="New password again" value={again} onChangeText={setAgain} secureTextEntry autoCapitalize="none" textContentType="newPassword" />
      <ErrorLine text={err} />
      <SheetButton label="Change password" onPress={save} busy={busy} disabled={!cur || !next || !again} />
    </Sheet>
  );
}

export function DeleteSheet({ visible, onClose, email }: { visible: boolean; onClose: () => void; email: string }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const matches = typed.trim().toLowerCase() === email.toLowerCase() && !!email;
  const run = () => Alert.alert("Delete your account for good?", "Every note, recording and series is erased. This can't be undone.", [
    { text: "Cancel", style: "cancel" },
    { text: "Delete everything", style: "destructive", onPress: async () => {
      setBusy(true); setErr(null);
      try { await deleteAccount(typed); } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't delete the account."); } finally { setBusy(false); }
    } },
  ]);
  return (
    <Sheet visible={visible} onClose={() => { setTyped(""); onClose(); }} gap={16}>
      <SheetHead title="Delete account" onClose={() => { setTyped(""); onClose(); }} />
      <T size={14} tone={color.secondary} style={{ lineHeight: 21 }}>
        This permanently erases your notes, recordings, series, progress and groups you own. Export your notes first if you want a copy.
      </T>
      <Field label={`Type ${email} to confirm`} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
      <ErrorLine text={err} />
      <SheetButton label="Delete my account" tone="danger" onPress={run} busy={busy} disabled={!matches} />
    </Sheet>
  );
}
