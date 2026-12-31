import { router } from "expo-router";
import {
  Bell, BookOpen, Check, ChevronRight, Download, Eye, Info, KeyRound, Lock, LogOut, Share2, Trash2, Type, UserX,
} from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, Share, Switch, View } from "react-native";
import { ChoiceChip, ErrorLine, Field, SheetButton, SheetHead } from "~/components/community";
import { Screen } from "~/components/screen";
import { Sheet } from "~/components/sheet";
import { Card, T } from "~/components/ui";
import { displayName, initials, signOut, useAuth } from "~/lib/auth";
import { BUNDLED_BIBLES } from "~/lib/bible-bundle";
import { updateContactSettings } from "~/lib/community";
import { simulateOffline, simulatingOffline } from "~/lib/net";
import { usePending } from "~/lib/offline-notes";
import {
  changePassword, DEFAULT_TRANSLATION, deleteAccount, exportData, getReminder, loadSettings, setReminder, timeLabel, updateName, updatePreferences,
  type Preferences, type Reminder, type SettingsData,
} from "~/lib/settings";
import { useLoad } from "~/lib/use-load";
import { color } from "~/theme";

type Open = null | "profile" | "password" | "delete" | "translation" | "display" | "reminders" | "privacy" | "about";

function Group({ children }: { children: ReactNode[] }) {
  const items = children.filter(Boolean);
  return (
    <Card>
      {items.map((c, i) => (
        <View key={i}>
          {i ? <View style={{ height: 1, backgroundColor: color.sunken }} /> : null}
          {c}
        </View>
      ))}
    </Card>
  );
}

function Row({ icon, label, value, onPress, tone = color.text, chevron = true, right }: { icon: ReactNode; label: string; value?: string | null; onPress?: () => void; tone?: string; chevron?: boolean; right?: ReactNode }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 17, backgroundColor: pressed ? color.sunken : color.surface })}>
      {icon}
      <T size={16} weight="medium" tone={tone} style={{ flex: 1 }} lines={1}>{label}</T>
      {value ? <T size={14} tone={color.grey} lines={1} style={{ maxWidth: 150 }}>{value}</T> : null}
      {right}
      {chevron ? <ChevronRight size={17} color={color.faint} /> : null}
    </Pressable>
  );
}

const DISPLAY: Record<Preferences["scripture_display_mode"], string> = { hidden: "Reference only", compact: "Short preview", full: "Full passage" };

export default function Settings() {
  const { session } = useAuth();
  const pending = usePending();
  const { data, refresh } = useLoad(loadSettings);
  const [open, setOpen] = useState<Open>(null);
  const [reminder, setReminderState] = useState<Reminder | null>(null);
  const [simOffline, setSimOffline] = useState(simulatingOffline());
  useEffect(() => { getReminder().then(setReminderState); }, []);
  const name = data?.profile.full_name || displayName(session);
  const close = () => setOpen(null);
  const translation = data?.prefs.default_bible_version ?? DEFAULT_TRANSLATION;
  const abbrev = BUNDLED_BIBLES.find((b) => b.id === translation)?.abbreviation ?? translation;
  const ic = (I: typeof Bell, tone: string = color.icon) => <I size={21} color={tone} />;

  const savePref = async (patch: Partial<Preferences>) => {
    try { await updatePreferences(patch); refresh(); } catch (e) { Alert.alert("Couldn't save", e instanceof Error ? e.message : ""); }
  };
  const runExport = async () => {
    try { await exportData(); } catch (e) { Alert.alert("Couldn't export", e instanceof Error ? e.message : "Try again when you're online."); }
  };
  const confirmSignOut = () =>
    Alert.alert(
      "Sign out?",
      // Signing out forgets this phone's offline copies, including anything not yet synced.
      pending ? `${pending === 1 ? "1 change hasn't" : `${pending} changes haven't`} synced yet. Signing out now deletes ${pending === 1 ? "it" : "them"} from this phone. Go online first to keep ${pending === 1 ? "it" : "them"}.` : undefined,
      [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => signOut() }],
    );

  return (
    <Screen onRefresh={refresh}>
      <T size={28} weight="bold" style={{ marginTop: 12, marginBottom: 18 }}>Settings</T>
      <View style={{ gap: 14 }}>
        <Pressable onPress={() => setOpen("profile")} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
          <Card style={{ padding: 18, flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: color.inverse, alignItems: "center", justifyContent: "center" }}>
              <T size={20} weight="semibold" tone={color.onInverse}>{initials(name)}</T>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <T size={17} weight="semibold" lines={1}>{name}</T>
              <T size={13} tone="#808080">View and edit your profile</T>
            </View>
            <ChevronRight size={18} color={color.grey} />
          </Card>
        </Pressable>

        <Group>
          {[
            <Row key="t" icon={ic(BookOpen)} label="Bible translation" value={abbrev} onPress={() => setOpen("translation")} />,
            <Row key="r" icon={ic(Bell)} label="Reminders" value={reminder ? (reminder.on ? timeLabel(reminder.hour, reminder.minute) : "Off") : ""} onPress={() => setOpen("reminders")} />,
            <Row key="d" icon={ic(Type)} label="Scripture in notes" value={DISPLAY[data?.prefs.scripture_display_mode ?? "compact"]} onPress={() => setOpen("display")} />,
          ]}
        </Group>

        <Group>
          {[
            <Row key="p" icon={ic(Eye)} label="What others can see" onPress={() => setOpen("privacy")} />,
            <Row key="s" icon={ic(Share2)} label="Shared notes" value={data ? String(data.sharedCount) : ""} onPress={() => router.push("/community")} />,
            <Row key="e" icon={ic(Download)} label="Export my notes" onPress={runExport} />,
            <Row key="x" icon={ic(Trash2)} label="Trash" onPress={() => router.push("/trash")} />,
          ]}
        </Group>

        <Group>
          {[
            <Row key="sh" icon={ic(Share2)} label="Share Scriptr" onPress={() => Share.share({ message: `I keep my sermon and Bible study notes in Scriptr: ${process.env.EXPO_PUBLIC_API_URL ?? ""}` })} />,
            <Row key="a" icon={ic(Info)} label="About" onPress={() => setOpen("about")} />,
          ]}
        </Group>

        <Group>{[<Row key="o" icon={ic(LogOut, color.secondary)} label="Sign out" tone={color.secondary} chevron={false} onPress={confirmSignOut} />]}</Group>

        {__DEV__ ? (
          // Development builds only: test offline mode without cutting the Mac's network (Expo needs it).
          <Card style={{ padding: 18, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T size={16} weight="medium">Simulate offline</T>
              <T size={13} tone={color.secondary}>Development only. Requests fail as if there were no connection.</T>
            </View>
            <Switch accessibilityLabel="Simulate offline" value={simOffline} onValueChange={(on) => { setSimOffline(on); simulateOffline(on); }} />
          </Card>
        ) : null}
        <T size={12} tone={color.muted} style={{ textAlign: "center" }}>Scriptr 1.0 · made in Lagos</T>
      </View>

      <ProfileSheet visible={open === "profile"} onClose={close} data={data} name={name} onSaved={refresh} onPassword={() => setOpen("password")} onDelete={() => setOpen("delete")} />
      <PasswordSheet visible={open === "password"} onClose={close} />
      <DeleteSheet visible={open === "delete"} onClose={close} email={data?.email ?? session?.user.email ?? ""} />
      <TranslationSheet visible={open === "translation"} onClose={close} value={translation} onPick={(id) => { close(); savePref({ default_bible_version: id }); }} />
      <Sheet visible={open === "display"} onClose={close} gap={14}>
        <SheetHead title="Scripture in notes" onClose={close} />
        <T size={13} tone={color.secondary}>How a reference shows inside a note. Tapping it always opens the full passage.</T>
        {(Object.keys(DISPLAY) as Preferences["scripture_display_mode"][]).map((k) => (
          <PickRow key={k} label={DISPLAY[k]} on={(data?.prefs.scripture_display_mode ?? "compact") === k} onPress={() => { close(); savePref({ scripture_display_mode: k }); }} />
        ))}
      </Sheet>
      <RemindersSheet visible={open === "reminders"} onClose={close} value={reminder} onChange={setReminderState} />
      <PrivacySheet visible={open === "privacy"} onClose={close} data={data} onSaved={refresh} />
      <Sheet visible={open === "about"} onClose={close} gap={14}>
        <SheetHead title="About Scriptr" onClose={close} />
        <T size={14} tone={color.secondary} style={{ lineHeight: 21 }}>
          A journal for sermons and Bible study. Your notes are private unless you share one with a group. {BUNDLED_BIBLES.length} freely licensed translations are on this phone, so Scripture works offline.
        </T>
        <T size={12} tone={color.grey}>Version 1.0</T>
      </Sheet>
    </Screen>
  );
}

function PickRow({ label, sub, on, onPress }: { label: string; sub?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={15} weight={on ? "semibold" : "medium"}>{label}</T>
        {sub ? <T size={12} tone={color.grey} lines={1}>{sub}</T> : null}
      </View>
      {on ? <Check size={18} color={color.coral} /> : null}
    </Pressable>
  );
}

function ProfileSheet({ visible, onClose, data, name, onSaved, onPassword, onDelete }: {
  visible: boolean; onClose: () => void; data: SettingsData | null; name: string; onSaved: () => void; onPassword: () => void; onDelete: () => void;
}) {
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (visible) { setDraft(name); setErr(null); } }, [visible, name]);
  const save = async () => {
    setBusy(true); setErr(null);
    try { await updateName(draft); onSaved(); onClose(); } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't save."); } finally { setBusy(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} gap={18}>
      <SheetHead title="Your profile" onClose={onClose} />
      <Field label="Name" value={draft} onChangeText={setDraft} maxLength={120} autoCapitalize="words" />
      <View style={{ gap: 6 }}>
        <T size={12} weight="medium" tone={color.secondary}>Email</T>
        <T size={15} tone={color.text}>{data?.email}</T>
      </View>
      <ErrorLine text={err} />
      <SheetButton label="Save" onPress={save} busy={busy} disabled={!draft.trim() || draft.trim() === name} />
      <View style={{ backgroundColor: color.field, borderRadius: 18 }}>
        <Pressable onPress={onPassword} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
          <KeyRound size={19} color={color.icon} />
          <T size={15} weight="medium" style={{ flex: 1 }}>Change password</T>
          <ChevronRight size={17} color={color.grey} />
        </Pressable>
        <View style={{ height: 1, backgroundColor: color.hairline }} />
        <Pressable onPress={onDelete} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
          <UserX size={19} color={color.danger} />
          <T size={15} weight="medium" tone={color.danger} style={{ flex: 1 }}>Delete account</T>
          <ChevronRight size={17} color={color.grey} />
        </Pressable>
      </View>
    </Sheet>
  );
}

function PasswordSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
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

function DeleteSheet({ visible, onClose, email }: { visible: boolean; onClose: () => void; email: string }) {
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

function TranslationSheet({ visible, onClose, value, onPick }: { visible: boolean; onClose: () => void; value: string; onPick: (id: string) => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} gap={10}>
      <SheetHead title="Bible translation" onClose={onClose} />
      <T size={13} tone={color.secondary}>Used for new scripture references. All of these work offline. NIV, ESV and NKJV aren't freely licensed, so they aren't included.</T>
      <ScrollView style={{ maxHeight: 460 }}>
        {BUNDLED_BIBLES.map((b) => <PickRow key={b.id} label={b.abbreviation} sub={b.name} on={b.id === value} onPress={() => onPick(b.id)} />)}
      </ScrollView>
    </Sheet>
  );
}

const TIMES: [number, number][] = [[6, 0], [7, 0], [12, 30], [18, 0], [20, 0], [21, 30]];

function RemindersSheet({ visible, onClose, value, onChange }: { visible: boolean; onClose: () => void; value: Reminder | null; onChange: (r: Reminder) => void }) {
  const r = value ?? { on: false, hour: 20, minute: 0 };
  const apply = async (next: Reminder) => {
    const ok = await setReminder(next);
    onChange(ok ? next : { ...next, on: false });
    if (!ok) Alert.alert("Notifications are off", "Allow notifications for Expo Go (or Scriptr) in the iPhone's Settings to get reminders.");
  };
  return (
    <Sheet visible={visible} onClose={onClose} gap={18}>
      <SheetHead title="Reminders" onClose={onClose} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: color.field, borderRadius: 16, padding: 16 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <T size={14} weight="medium" tone={color.text}>Daily study reminder</T>
          <T size={12} tone={color.grey}>A gentle nudge from this phone. Nothing is sent from a server.</T>
        </View>
        <Switch accessibilityLabel="Daily study reminder" value={r.on} onValueChange={(on) => apply({ ...r, on })} trackColor={{ true: color.coral }} />
      </View>
      <View style={{ gap: 10, opacity: r.on ? 1 : 0.5 }}>
        <T size={12} weight="medium" tone={color.secondary}>Time</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {TIMES.map(([h, m]) => (
            <ChoiceChip key={`${h}:${m}`} label={timeLabel(h, m)} selected={r.hour === h && r.minute === m} onPress={() => apply({ on: true, hour: h, minute: m })} />
          ))}
        </View>
      </View>
    </Sheet>
  );
}

function PrivacySheet({ visible, onClose, data, onSaved }: { visible: boolean; onClose: () => void; data: SettingsData | null; onSaved: () => void }) {
  const p = data?.profile;
  const [phone, setPhone] = useState(p?.phone ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) { setPhone(p?.phone ?? ""); setErr(null); } }, [visible, p?.phone]);
  const save = async (patch: Parameters<typeof updateContactSettings>[0]) => {
    setErr(null); setBusy(true);
    try { await updateContactSettings(patch); onSaved(); } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't save."); } finally { setBusy(false); }
  };
  const toggle = (label: string, sub: string, on: boolean, key: "find_by_email" | "find_by_phone") => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
      <View style={{ flex: 1, gap: 3 }}>
        <T size={14} weight="medium" tone={color.text}>{label}</T>
        <T size={12} tone={color.grey}>{sub}</T>
      </View>
      <Switch accessibilityLabel={label} value={on} disabled={busy} onValueChange={(v) => save({ [key]: v })} trackColor={{ true: color.coral }} />
    </View>
  );
  return (
    <Sheet visible={visible} onClose={onClose} gap={16}>
      <SheetHead title="What others can see" onClose={onClose} />
      <View style={{ backgroundColor: color.accentSoft, borderRadius: 16, padding: 16, flexDirection: "row", gap: 10 }}>
        <Lock size={16} color={color.accent} />
        <T size={13} tone={color.text} style={{ flex: 1, lineHeight: 19 }}>Friends and group members see your name, streak, which days you wrote this week, and your badges. Never your notes, scriptures or tags — unless you share a note with a group.</T>
      </View>
      <View style={{ backgroundColor: color.field, borderRadius: 18 }}>
        {toggle("Find me by email", "People who know your email can send a request", p?.find_by_email ?? true, "find_by_email")}
        <View style={{ height: 1, backgroundColor: color.hairline }} />
        {toggle("Find me by phone", "Only if you add your number below", p?.find_by_phone ?? true, "find_by_phone")}
      </View>
      <Field label="Phone number (optional)" value={phone} onChangeText={setPhone} placeholder="+234 801 234 5678" keyboardType="phone-pad" />
      <ErrorLine text={err} />
      <SheetButton label="Save phone" tone="light" onPress={() => save({ phone })} busy={busy} disabled={(phone || "") === (p?.phone ?? "")} />
    </Sheet>
  );
}
