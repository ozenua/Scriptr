import { router } from "expo-router";
import { BookUser, ChevronLeft, Lock, Share2 } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, Share, View } from "react-native";
import { Avatar } from "~/components/community";
import { Screen } from "~/components/screen";
import { Card, CircleButton, T } from "~/components/ui";
import { firstName, inviteLink, requestFriend } from "~/lib/community";
import { scanContacts, type ContactMatch, type ContactScan } from "~/lib/contacts";
import { loadSettings } from "~/lib/settings";
import { color } from "~/theme";

/** Find friends from your contacts: who among them uses Scriptr and lets people find them. */
export default function FindFriends() {
  const [scan, setScan] = useState<ContactScan | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hasPhone, setHasPhone] = useState(true);
  const [code, setCode] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const run = async () => {
    setBusy(true); setErr(null);
    try {
      const s = await loadSettings();
      setHasPhone(!!s.profile.phone);
      setCode(s.profile.friend_code);
      setScan(await scanContacts(s.profile.phone));
    } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't check your contacts."); }
    finally { setBusy(false); }
  };

  const add = async (m: ContactMatch) => {
    setPending(m.id); setErr(null);
    try {
      const r = await requestFriend(m.id);
      setScan((s) => s?.status === "ok" ? { ...s, matches: s.matches.map((x) => x.id === m.id ? { ...x, relation: r === "accepted" ? "friend" : "requested" } : x) } : s);
    } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't send the request."); }
    finally { setPending(null); }
  };

  const invite = () => {
    const message = code ? `I keep my sermon and Bible study notes on Scriptr. Add me: ${inviteLink("friend", code)}` : "I keep my sermon and Bible study notes on Scriptr.";
    Share.share({ message }).catch(() => {});
  };

  return (
    <Screen tabBar={false}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <CircleButton label="Back" onPress={() => router.back()}><ChevronLeft size={22} color={color.ink} /></CircleButton>
      </View>
      <T size={28} weight="bold" style={{ marginTop: 22 }}>Find friends</T>
      <T size={15} tone={color.secondary} style={{ marginTop: 8, lineHeight: 22 }}>See which of your contacts already use Scriptr.</T>

      <View style={{ gap: 16, marginTop: 24 }}>
        {!scan || scan.status === "denied" ? (
          <Card style={{ padding: 20, gap: 14 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color.accentSoft, alignItems: "center", justifyContent: "center" }}>
              <BookUser size={22} color={color.accent} />
            </View>
            <T size={17} weight="semibold">{scan?.status === "denied" ? "Contacts access is off" : "Check your contacts"}</T>
            <T size={14} tone={color.secondary} style={{ lineHeight: 21 }}>
              {scan?.status === "denied"
                ? scan.canAskAgain ? "Scriptr needs your permission to look at your contacts." : "Turn on Contacts for this app in the Settings app, then come back."
                : "Numbers and emails in your contacts are checked against people on Scriptr who allow being found. Nothing from your address book is saved."}
            </T>
            <Pressable
              accessibilityRole="button" onPress={scan?.status === "denied" && !scan.canAskAgain ? () => Linking.openSettings() : run} disabled={busy}
              style={({ pressed }) => ({ height: 52, borderRadius: 26, backgroundColor: "#191919", alignItems: "center", justifyContent: "center", opacity: pressed || busy ? 0.8 : 1 })}
            >
              {busy ? <ActivityIndicator color="#fff" /> : <T size={15} weight="semibold" tone="#fff">{scan?.status === "denied" && !scan.canAskAgain ? "Open Settings" : "Allow contacts"}</T>}
            </Pressable>
          </Card>
        ) : null}

        {err ? <T size={14} tone={color.danger}>{err}</T> : null}

        {scan?.status === "ok" ? (
          <>
            {!hasPhone ? (
              <Pressable onPress={() => router.push("/profile/edit")} accessibilityRole="button">
                <Card style={{ padding: 16, backgroundColor: color.accentSoft }}>
                  <T size={13} tone={color.accent} style={{ lineHeight: 19 }}>Add your phone number in Edit profile so local numbers in your contacts (without a country code) can be matched too.</T>
                </Card>
              </Pressable>
            ) : null}

            <T size={11} weight="semibold" tone={color.grey}>{scan.matches.length ? `${scan.matches.length} ON SCRIPTR` : "ON SCRIPTR"}</T>
            {scan.matches.length ? (
              <Card>
                {scan.matches.map((m, i) => (
                  <View key={m.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: color.sunken }}>
                    <Avatar id={m.id} name={m.full_name} size={42} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={15} weight="medium" lines={1}>{m.full_name}</T>
                      {m.contactName && m.contactName !== m.full_name ? <T size={12} tone={color.grey} lines={1}>{m.contactName} in your contacts</T> : null}
                    </View>
                    {m.relation === "none" || m.relation === "incoming" ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`${m.relation === "incoming" ? "Accept" : "Add"} ${firstName(m.full_name)}`} onPress={() => add(m)} disabled={pending === m.id}
                        style={({ pressed }) => ({ minWidth: 70, alignItems: "center", backgroundColor: color.inverse, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, opacity: pressed ? 0.8 : 1 })}>
                        {pending === m.id ? <ActivityIndicator size="small" color="#fff" /> : <T size={13} weight="semibold" tone="#fff">{m.relation === "incoming" ? "Accept" : "Add"}</T>}
                      </Pressable>
                    ) : <T size={13} tone={color.grey}>{m.relation === "friend" ? "Friends" : "Requested"}</T>}
                  </View>
                ))}
              </Card>
            ) : (
              <Card style={{ padding: 20, gap: 6 }}>
                <T size={16} weight="semibold">No one yet</T>
                <T size={14} tone={color.secondary} style={{ lineHeight: 21 }}>
                  None of your {scan.checked} contacts are on Scriptr, or they've turned off being found. Invite them instead.
                </T>
              </Card>
            )}
            {scan.limited ? <T size={12} tone={color.grey} style={{ lineHeight: 18 }}>You shared only some contacts with Scriptr. To check more, change it in the Settings app.</T> : null}

            <Pressable onPress={invite} accessibilityRole="button">
              <Card style={{ padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Share2 size={19} color={color.icon} />
                <T size={15} weight="medium" style={{ flex: 1 }}>Invite friends to Scriptr</T>
              </Card>
            </Pressable>
          </>
        ) : null}

        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Lock size={16} color={color.grey} />
          <T size={12} tone={color.grey} style={{ flex: 1, lineHeight: 18 }}>Friends see your streak, your week and your badges — never your notes.</T>
        </View>
      </View>
    </Screen>
  );
}
