import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { AuthScreen, Field, FooterLink, FormError } from "~/components/auth-form";
import { PrimaryButton } from "~/components/ui";
import { useAuth } from "~/lib/auth";
import { markHandled, openResetLink, setNewPassword, wasHandled } from "~/lib/password-reset";
import { color } from "~/theme";

/** Opened by the reset email (scriptr://reset?code=…). */
export default function Reset() {
  const params = useLocalSearchParams<{ code?: string; error_description?: string }>();
  // Expo Go can drop the query when the link cold-starts the app, so read the opening URL too.
  const url = Linking.useURL();
  const q = url ? Linking.parse(url).queryParams ?? {} : {};
  const pick = (k: string) => params[k as "code"] ?? (typeof q[k] === "string" ? (q[k] as string) : undefined);
  const code = pick("code");
  const error_description = pick("error_description");
  const [stage, setStage] = useState<"opening" | "choose" | "bad">("opening");
  const [error, setError] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const used = useRef<string | null>(null);
  const { session, loading } = useAuth();

  // Leave for the normal start: home if signed in, else Log in.
  const leave = () => router.replace(session ? "/" : "/sign-in");

  // Opening the app from the link, the code can arrive just after the first render: wait a moment before giving up.
  // Expo Go (and a reopened app) can replay the last link it was opened with, so a code already handled, or no code
  // while signed in, goes on to the app instead of showing an error for an old email.
  useEffect(() => {
    if (loading) return;
    if (!code) {
      const t = setTimeout(() => {
        if (session && !error_description) return leave();
        setError(error_description ? "This link has expired. Ask for a new one." : "This link isn't complete. Ask for a new one.");
        setStage("bad");
      }, error_description ? 0 : 1500);
      return () => clearTimeout(t);
    }
    if (used.current === code) return;
    used.current = code;
    (async () => {
      if (await wasHandled(code)) return leave();
      await markHandled(code);
      openResetLink(code)
        .then(() => setStage("choose"))
        .catch((e) => {
          // Signed in already: an old link isn't worth an error screen.
          if (session) return leave();
          setError(e instanceof Error ? e.message : "This link has expired.");
          setStage("bad");
        });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, error_description, loading]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setNewPassword(pw, again);
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save it. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (stage === "opening")
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.page }}>
        <ActivityIndicator color={color.muted} />
      </View>
    );

  if (stage === "bad")
    return (
      <AuthScreen title="Link didn't work" subtitle="Reset links work once, for an hour, on the phone that asked for them."
        footer={<><PrimaryButton label="Send a new link" onPress={() => router.replace("/forgot")} /><FooterLink prompt="Know it after all?" action="Log in" onPress={() => router.replace("/sign-in")} /></>}>
        <FormError message={error} />
      </AuthScreen>
    );

  return (
    <AuthScreen title="Choose a new password" subtitle="You'll stay signed in on this phone."
      footer={<PrimaryButton label="Save password" busy={busy} disabled={busy || !pw || !again} onPress={save} />}>
      <FormError message={error} />
      <Field label="New password" placeholder="At least 8 characters" password autoComplete="new-password" textContentType="newPassword" value={pw} onChangeText={setPw} autoFocus />
      <Field label="Type it again" placeholder="Same password" password autoComplete="new-password" textContentType="newPassword" value={again} onChangeText={setAgain} onSubmitEditing={save} />
    </AuthScreen>
  );
}
