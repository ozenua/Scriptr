import { router } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { AuthScreen, Field, FooterLink, FormError } from "~/components/auth-form";
import { PrimaryButton, T } from "~/components/ui";
import { supabase, supabaseConfigured } from "~/lib/supabase";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(supabaseConfigured ? null : "The app isn't set up yet: add the Supabase values to mobile/.env.");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error)
      setError(error.message.includes("Email not confirmed") ? "Please confirm your email first. Check your inbox for the link." : "That email and password don't match an account.");
  }

  return (
    <AuthScreen
      title="Welcome back"
      subtitle="Your notes, series and scriptures are where you left them."
      footer={
        <>
          <PrimaryButton label="Log in" busy={busy} disabled={busy || !email || !password} onPress={submit} />
          <FooterLink prompt="New here?" action="Create a journal" onPress={() => router.replace("/sign-up")} />
        </>
      }
    >
      <FormError message={error} />
      <Field label="Email" placeholder="you@example.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" value={email} onChangeText={setEmail} />
      <View style={{ gap: 12 }}>
        <Field label="Password" placeholder="Your password" password autoComplete="current-password" textContentType="password" value={password} onChangeText={setPassword} onSubmitEditing={submit} />
        <Pressable style={{ alignSelf: "flex-end" }} hitSlop={8} onPress={() => Linking.openURL(`${process.env.EXPO_PUBLIC_API_URL ?? ""}/forgot-password`)}>
          <T size={14} weight="medium">Forgot password?</T>
        </Pressable>
      </View>
    </AuthScreen>
  );
}
