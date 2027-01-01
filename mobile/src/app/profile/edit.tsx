import { router, usePreventRemove } from "expo-router";
import { ChevronRight, KeyRound, Mail, UserX } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, View } from "react-native";
import { DeleteSheet, PasswordSheet } from "~/components/account-sheets";
import { ErrorLine, Field, SheetButton, SheetHead } from "~/components/community";
import { Screen } from "~/components/screen";
import { Sheet } from "~/components/sheet";
import { BackButton, Card, Loading, T } from "~/components/ui";
import { initials } from "~/lib/auth";
import { changeEmail, loadSettings, saveProfile } from "~/lib/settings";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

type Open = null | "email" | "password" | "delete";

/** Edit profile: name, phone and email, plus password and account deletion. */
export default function EditProfile() {
  const { data, error, refresh } = useLoad(loadSettings);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (data && !loaded.current) {
      loaded.current = true;
      setName(data.profile.full_name ?? "");
      setPhone(data.profile.phone ?? "");
    }
  }, [data]);

  const savedName = data?.profile.full_name ?? "";
  const savedPhone = data?.profile.phone ?? "";
  const dirty = !!data && (name.trim() !== savedName || phone.trim() !== savedPhone);
  const canSave = dirty && !!name.trim() && !busy;

  const save = async () => {
    if (!canSave) return;
    setBusy(true); setErr(null);
    try {
      await saveProfile({ name, phone });
      loaded.current = false;
      await refresh();
      router.back();
    } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't save your profile."); }
    finally { setBusy(false); }
  };

  // Ask before leaving with unsaved changes (back button and swipe). Discard turns the guard off, then leaves.
  const [discarding, setDiscarding] = useState(false);
  usePreventRemove(dirty && !busy && !discarding, () => {
    Alert.alert("Discard changes?", "Your edits to your profile haven't been saved.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => setDiscarding(true) },
    ]);
  });
  useEffect(() => { if (discarding) router.back(); }, [discarding]);

  return (
    <Screen tabBar={false}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <BackButton onPress={() => router.back()} />
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canSave }} onPress={save} disabled={!canSave} hitSlop={10}>
          {busy ? <ActivityIndicator color={color.coral} /> : <T size={16} weight="semibold" tone={canSave ? color.coral : color.muted}>Save</T>}
        </Pressable>
      </View>
      <T size={28} weight="bold" style={{ marginTop: 22 }}>Edit profile</T>

      {error ? <T size={14} tone={color.danger} style={{ marginTop: 16 }}>{error}</T> : null}
      {!data && !error ? <Loading /> : null}

      {data ? (
        <View style={{ gap: 24, marginTop: 24 }}>
          <View style={{ alignItems: "center", gap: 10 }}>
            <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: color.inverse, alignItems: "center", justifyContent: "center" }}>
              <T size={32} weight="semibold" tone={color.onInverse}>{initials(name || savedName || "You")}</T>
            </View>
            <T size={13} tone={color.secondary}>Friends see your initials and name.</T>
          </View>

          <Card style={{ padding: 18, gap: 16 }}>
            <Field label="Name" value={name} onChangeText={setName} maxLength={120} autoCapitalize="words" autoComplete="name" textContentType="name" returnKeyType="next" />
            <View style={{ gap: 8 }}>
              <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="+234 801 234 5678" />
              <T size={12} tone={color.secondary}>Optional. Include your country code. Friends can find you by it if you allow that in What others can see.</T>
            </View>
            <ErrorLine text={err} />
          </Card>

          <Card style={{ paddingVertical: 4, paddingHorizontal: 18 }}>
            <Row icon={<Mail size={19} color={color.icon} />} label="Email" value={data.email} onPress={() => setOpen("email")} />
            <View style={{ height: 1, backgroundColor: color.hairline }} />
            <Row icon={<KeyRound size={19} color={color.icon} />} label="Change password" onPress={() => setOpen("password")} />
          </Card>

          <Card style={{ paddingVertical: 4, paddingHorizontal: 18 }}>
            <Row icon={<UserX size={19} color={color.danger} />} label="Delete account" danger onPress={() => setOpen("delete")} />
          </Card>
        </View>
      ) : null}

      <EmailSheet visible={open === "email"} current={data?.email ?? ""} onClose={() => setOpen(null)} />
      <PasswordSheet visible={open === "password"} onClose={() => setOpen(null)} />
      <DeleteSheet visible={open === "delete"} onClose={() => setOpen(null)} email={data?.email ?? ""} />
    </Screen>
  );
}

function Row({ icon, label, value, danger, onPress }: { icon: React.ReactNode; label: string; value?: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 16, opacity: pressed ? 0.6 : 1 })}>
      {icon}
      <T size={15} weight="medium" tone={danger ? color.danger : color.ink}>{label}</T>
      <T size={14} tone={color.secondary} lines={1} style={{ flex: 1, textAlign: "right" }}>{value ?? ""}</T>
      <ChevronRight size={17} color={color.grey} />
    </Pressable>
  );
}

/** Change email: Supabase sends a confirmation link; nothing changes until it's confirmed. */
function EmailSheet({ visible, current, onClose }: { visible: boolean; current: string; onClose: () => void }) {
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  useEffect(() => { if (visible) { setNext(""); setErr(null); setSent(null); } }, [visible]);
  const send = async () => {
    setBusy(true); setErr(null);
    try { await changeEmail(next); setSent(next.trim().toLowerCase()); }
    catch (e) { setErr(e instanceof Error ? e.message : "Couldn't start the change."); }
    finally { setBusy(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} gap={16}>
      <SheetHead title="Change email" onClose={onClose} />
      {sent ? (
        <>
          <T size={15} style={{ lineHeight: 22 }}>Check {sent} for a confirmation link. Your email stays {current} until you open it.</T>
          <SheetButton label="Done" onPress={onClose} />
        </>
      ) : (
        <>
          <T size={14} tone={color.secondary} style={{ lineHeight: 21 }}>You sign in with {current}. We'll email a link to confirm the new address.</T>
          <Field label="New email" value={next} onChangeText={setNext} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
          <ErrorLine text={err} />
          <SheetButton label="Send confirmation link" onPress={send} busy={busy} disabled={!next.trim()} />
        </>
      )}
    </Sheet>
  );
}
