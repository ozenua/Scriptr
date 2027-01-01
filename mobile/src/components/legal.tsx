import AsyncStorage from "@react-native-async-storage/async-storage";
import { LEGAL_VERSION } from "@shared/legal";
import { Check } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { ErrorLine, SheetButton } from "~/components/community";
import { Sheet } from "~/components/sheet";
import { T } from "~/components/ui";
import { signOut, useAuth } from "~/lib/auth";
import { supabase } from "~/lib/supabase";
import { color, font } from "~/theme";

export const openLegal = (page: "terms" | "privacy") => Linking.openURL(`${process.env.EXPO_PUBLIC_API_URL ?? ""}/${page}`);
export const acceptance = () => ({ terms_version: LEGAL_VERSION, terms_accepted_at: new Date().toISOString() });

function Links() {
  return (
    <>
      the <Text onPress={() => openLegal("terms")} style={{ color: color.ink, fontFamily: font.medium, textDecorationLine: "underline" }}>Terms of Use</Text>, including no tolerance for
      abusive content, and the <Text onPress={() => openLegal("privacy")} style={{ color: color.ink, fontFamily: font.medium, textDecorationLine: "underline" }}>Privacy Policy</Text>.
    </>
  );
}

/** The sign-up checkbox. */
export function AgreeRow({ agreed, onToggle }: { agreed: boolean; onToggle: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} accessibilityLabel="I agree to the Terms of Use and Privacy Policy" onPress={onToggle} hitSlop={10}
        style={{ width: 24, height: 24, borderRadius: 7, marginTop: 1, alignItems: "center", justifyContent: "center", backgroundColor: agreed ? color.inverse : color.field, borderWidth: agreed ? 0 : 1.5, borderColor: color.muted }}>
        {agreed ? <Check size={15} color="#fff" strokeWidth={3} /> : null}
      </Pressable>
      <T size={14} tone={color.secondary} style={{ flex: 1, lineHeight: 21 }}>I agree to <Links /></T>
    </View>
  );
}

const LOCAL = "scriptr:terms-accepted";

/**
 * Accounts that haven't agreed to the current terms (made before they existed, or the terms changed)
 * are asked once. Offline, the answer is kept on the phone and saved to the account later.
 */
export function TermsGate() {
  const { session } = useAuth();
  const [local, setLocal] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const saved = session?.user.user_metadata?.terms_version === LEGAL_VERSION;
  // iOS drops a modal presented while the first screens are still mounting, so wait a moment after sign-in.
  const [ready, setReady] = useState(false);
  const signedIn = !!session;
  useEffect(() => {
    if (!signedIn) return setReady(false);
    const t = setTimeout(() => setReady(true), 1200);
    return () => clearTimeout(t);
  }, [signedIn]);

  useEffect(() => { AsyncStorage.getItem(LOCAL).then(setLocal).catch(() => setLocal(null)); }, []);
  // Agreed while offline: save it to the account when we can.
  useEffect(() => {
    if (session && !saved && local === LEGAL_VERSION) supabase.auth.updateUser({ data: acceptance() }).catch(() => {});
  }, [session, saved, local]);

  const agree = async () => {
    setBusy(true); setErr(null);
    await AsyncStorage.setItem(LOCAL, LEGAL_VERSION).catch(() => {});
    const { error } = await supabase.auth.updateUser({ data: acceptance() }).catch((e: Error) => ({ error: e }));
    setBusy(false);
    if (error && !/network|fetch|offline/i.test(error.message)) return setErr(error.message);
    setLocal(LEGAL_VERSION);
  };
  const visible = ready && !!session && !saved && local !== undefined && local !== LEGAL_VERSION;
  return (
    <Sheet visible={visible} onClose={() => {}} gap={14}>
      <T size={22} weight="bold">Before you carry on</T>
      <T size={14} tone={color.secondary} style={{ lineHeight: 21 }}>
        Scriptr now has Terms of Use and a Privacy Policy. Groups and friends are for building each other up, so the terms set out what
        isn&apos;t allowed, and how to report or block someone. To keep using Scriptr, please agree to <Links />
      </T>
      <ErrorLine text={err} />
      <SheetButton label="I agree" onPress={agree} busy={busy} />
      <Pressable onPress={() => signOut()} style={{ alignSelf: "center", padding: 6 }}><T size={14} tone={color.grey}>Sign out</T></Pressable>
    </Sheet>
  );
}
