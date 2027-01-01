import * as ImagePicker from "expo-image-picker";
import { router, usePreventRemove } from "expo-router";
import { Camera, ChevronLeft, ChevronRight, Trash2 } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, TextInput, View, type TextInputProps } from "react-native";
import { DeleteSheet, PasswordSheet } from "~/components/account-sheets";
import { Avatar } from "~/components/avatar";
import { ErrorLine, Field, SheetButton, SheetHead } from "~/components/community";
import { Screen } from "~/components/screen";
import { Sheet } from "~/components/sheet";
import { Card, CircleButton, Loading, T } from "~/components/ui";
import { useAuth } from "~/lib/auth";
import { changeEmail, loadProfileExtras, loadSettings, openSettingsSheet, removeAvatar, saveProfileDetails, splitName, uploadAvatar } from "~/lib/settings";
import { useLoad } from "~/lib/use-load";
import { color, font, track } from "~/theme";

type Open = null | "email" | "password" | "delete";
const BIO_MAX = 160;
const RED = "#e23c2e";

async function load() {
  const [settings, extras] = await Promise.all([loadSettings(), loadProfileExtras()]);
  return { settings, extras };
}

/** Figma "YOU / edit profile": names beside the photo, location, bio, private info and delete. */
export default function EditProfile() {
  const { session } = useAuth();
  const { data, error, refresh } = useLoad(load);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [phone, setPhone] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [location, setLocation] = useState("");
  const [bio, setBio] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const loaded = useRef(false);

  const saved = data ? { ...splitName(data.settings.profile.full_name ?? ""), phone: data.settings.profile.phone ?? "", location: data.extras.location, bio: data.extras.bio } : null;
  useEffect(() => {
    if (data && !loaded.current) {
      loaded.current = true;
      const s = splitName(data.settings.profile.full_name ?? "");
      setFirst(s.first); setLast(s.last); setPhone(data.settings.profile.phone ?? ""); setLocation(data.extras.location); setBio(data.extras.bio);
    }
  }, [data]);

  const dirty = !!saved && (first.trim() !== saved.first || last.trim() !== saved.last || phone.trim() !== saved.phone || location.trim() !== saved.location || bio.trim() !== saved.bio);
  const canSave = dirty && !!first.trim() && !busy;

  const save = async () => {
    if (!canSave || !data) return;
    setBusy(true); setErr(null);
    try {
      await saveProfileDetails({ first, last, phone, location, bio, extras: data.extras.available });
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

  // Photos save straight away (the picker crops them square); names and the rest wait for Save.
  const setPhoto = async (source: "camera" | "library") => {
    const perm = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert(source === "camera" ? "Camera access is off" : "Photo access is off", "Turn it on for Expo Go in the Settings app to add a photo.");
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.5 };
    const res = source === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const asset = res.canceled ? null : res.assets[0];
    if (!asset) return;
    setPhotoBusy(true);
    try { await uploadAvatar(asset.uri, asset.mimeType ?? "image/jpeg"); loaded.current = true; await refresh(); }
    catch (e) { Alert.alert("Couldn't add the photo", e instanceof Error ? e.message : "Try again."); }
    finally { setPhotoBusy(false); }
  };
  const dropPhoto = async () => {
    setPhotoBusy(true);
    try { await removeAvatar(); await refresh(); }
    catch (e) { Alert.alert("Couldn't remove the photo", e instanceof Error ? e.message : "Try again."); }
    finally { setPhotoBusy(false); }
  };
  const photoMenu = () => {
    if (!data?.extras.photos) return Alert.alert("Photos aren't switched on yet", "They arrive with the next database update.");
    Alert.alert("Profile photo", undefined, [
      { text: "Take photo", onPress: () => void setPhoto("camera") },
      { text: "Choose from library", onPress: () => void setPhoto("library") },
      ...(data.extras.avatarUrl ? [{ text: "Remove photo", style: "destructive" as const, onPress: () => void dropPhoto() }] : []),
      { text: "Cancel", style: "cancel" as const },
    ]);
  };

  const email = data?.settings.email ?? session?.user.email ?? "";
  const verified = !!session?.user.email_confirmed_at;
  const letter = (first.trim() || saved?.first || "S")[0]!.toUpperCase();

  return (
    <Screen tabBar={false}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <CircleButton label="Back" onPress={() => router.back()}><ChevronLeft size={22} color={color.ink} /></CircleButton>
        <View style={{ width: 32 }} />
        <T size={17} weight="semibold" style={{ flex: 1, textAlign: "center" }}>Edit profile</T>
        <Pressable
          accessibilityRole="button" accessibilityLabel="Save" accessibilityState={{ disabled: !canSave }}
          onPress={save} disabled={!canSave}
          style={({ pressed }) => ({ minWidth: 76, height: 44, paddingHorizontal: 22, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#191919", opacity: !canSave ? 0.35 : pressed ? 0.8 : 1 })}
        >
          {busy ? <ActivityIndicator color="#ffffff" /> : <T size={15} weight="semibold" tone="#ffffff">Save</T>}
        </Pressable>
      </View>

      {error ? <T size={14} tone={color.danger} style={{ marginTop: 16 }}>{error}</T> : null}
      {!data && !error ? <Loading /> : null}

      {data ? (
        <View style={{ gap: 16, marginTop: 30 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={{ flex: 1, gap: 10 }}>
              <BoxField label="First name" value={first} onChangeText={setFirst} maxLength={60} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" />
              <BoxField label="Last name" value={last} onChangeText={setLast} maxLength={60} autoCapitalize="words" autoComplete="family-name" textContentType="familyName" />
            </View>
            <Pressable
              accessibilityRole="button" accessibilityLabel={data.extras.avatarUrl ? "Change photo" : "Add photo"}
              onPress={photoMenu} disabled={photoBusy} hitSlop={6}
              style={({ pressed }) => ({ width: 104, height: 104, opacity: pressed ? 0.85 : 1 })}
            >
              <View style={{ position: "absolute", top: 6, left: 0 }}>
                <Avatar url={data.extras.avatarUrl} letters={letter} size={92} />
                {photoBusy ? (
                  <View style={{ position: "absolute", top: 0, left: 0, width: 92, height: 92, borderRadius: 46, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" }}>
                    <ActivityIndicator color="#ffffff" />
                  </View>
                ) : null}
              </View>
              <View style={{ position: "absolute", left: 64, top: 64, width: 34, height: 34, borderRadius: 17, backgroundColor: color.surface, borderWidth: 3, borderColor: color.page, alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.14, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 }}>
                <Camera size={15} color={color.ink} />
              </View>
            </Pressable>
          </View>

          {data.extras.available ? (
            <>
              <BoxField label="Location" value={location} onChangeText={setLocation} maxLength={80} autoCapitalize="words" placeholder="City, country" />
              <View style={{ backgroundColor: color.surface, borderRadius: 18, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 6 }}>
                <View style={{ flexDirection: "row" }}>
                  <T size={11} weight="medium" tone={color.muted} style={{ flex: 1 }}>Bio</T>
                  <T size={11} tone="#c0c0c0">{bio.length}/{BIO_MAX}</T>
                </View>
                <TextInput
                  accessibilityLabel="Bio" value={bio} onChangeText={(t) => setBio(t.slice(0, BIO_MAX))} maxLength={BIO_MAX} multiline
                  placeholder="Share a little about yourself." placeholderTextColor={color.muted}
                  style={{ minHeight: 50, padding: 0, fontFamily: font.regular, fontSize: 16, letterSpacing: track(16), color: color.ink, textAlignVertical: "top" }}
                />
              </View>
            </>
          ) : null}
          <ErrorLine text={err} />

          <Card style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4, gap: 4 }}>
            <T size={17} weight="semibold">Private info</T>
            <Row label="Email" chip={verified ? "Verified" : undefined} value={email} onPress={() => setOpen("email")} />
            <View style={{ height: 1, backgroundColor: color.sunken }} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 }}>
              <T size={15} weight="medium" tone={color.text}>Phone</T>
              <TextInput
                accessibilityLabel="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber"
                placeholder="+234 801 234 5678" placeholderTextColor={color.muted}
                style={{ flex: 1, textAlign: "right", paddingVertical: 4, fontFamily: font.regular, fontSize: 14, letterSpacing: track(14), color: color.text }}
              />
            </View>
            <T size={12} tone={color.muted} style={{ marginTop: -6, marginBottom: 8, lineHeight: 17 }}>Include your country code. Friends who have your number can find you on Scriptr; change that in What others can see.</T>
            <View style={{ height: 1, backgroundColor: color.sunken }} />
            <Row label="Notification settings" onPress={() => { openSettingsSheet("reminders"); router.navigate("/settings"); }} />
            <View style={{ height: 1, backgroundColor: color.sunken }} />
            <Row label="Change password" onPress={() => setOpen("password")} />
          </Card>

          <Pressable accessibilityRole="button" accessibilityLabel="Delete account" onPress={() => setOpen("delete")} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
            <Card style={{ padding: 20, flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Trash2 size={20} color={RED} />
              <T size={16} weight="medium" tone={RED} style={{ flex: 1 }}>Delete account</T>
              <ChevronRight size={17} color={RED} />
            </Card>
          </Pressable>
          <T size={12} tone={color.muted} style={{ textAlign: "center", lineHeight: 18, paddingHorizontal: 12 }}>
            Your notes are yours. Export them before you go — deleting is permanent.
          </T>
        </View>
      ) : null}

      <EmailSheet visible={open === "email"} current={email} onClose={() => setOpen(null)} />
      <PasswordSheet visible={open === "password"} onClose={() => setOpen(null)} />
      <DeleteSheet visible={open === "delete"} onClose={() => setOpen(null)} email={email} />
    </Screen>
  );
}

/** A white field with its label inside, as in the Figma edit profile frame. */
function BoxField({ label, ...p }: TextInputProps & { label: string }) {
  return (
    <View style={{ backgroundColor: color.surface, borderRadius: 18, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, gap: 4 }}>
      <T size={11} weight="medium" tone={color.muted}>{label}</T>
      <TextInput
        accessibilityLabel={label} placeholderTextColor={color.muted} {...p}
        style={{ padding: 0, fontFamily: font.medium, fontSize: 16, letterSpacing: track(16), color: color.ink }}
      />
    </View>
  );
}

function Row({ label, chip, value, onPress }: { label: string; chip?: string; value?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[label, chip, value].filter(Boolean).join(", ")} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 16, opacity: pressed ? 0.6 : 1 })}>
      <T size={15} weight="medium" tone={color.text}>{label}</T>
      {chip ? (
        <View style={{ backgroundColor: "#e4f5ea", borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
          <T size={11} weight="semibold" tone="#1f7a4d">{chip}</T>
        </View>
      ) : null}
      <T size={13} tone={color.grey} lines={1} style={{ flex: 1, textAlign: "right" }}>{value ?? ""}</T>
      <ChevronRight size={16} color={color.muted} />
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
