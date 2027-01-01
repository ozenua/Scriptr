import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AuthScreen, Field, FooterLink, FormError } from "~/components/auth-form";
import { PrimaryButton, T } from "~/components/ui";
import { sendResetEmail } from "~/lib/password-reset";
import { color } from "~/theme";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter the email you signed up with.");
    setBusy(true);
    setError(null);
    try {
      await sendResetEmail(email);
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send the email. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <AuthScreen
        title="Check your email"
        subtitle={`If there's an account for ${email.trim()}, a reset link is on its way. It expires after an hour.`}
        footer={
          <>
            <PrimaryButton label="Back to log in" onPress={() => router.replace("/sign-in")} />
            <FooterLink prompt="No email?" action="Send it again" onPress={() => setSent(false)} />
          </>
        }
      >
        <View style={{ backgroundColor: color.hairline, borderRadius: 16, padding: 16 }}>
          <T size={15} tone={color.secondary} style={{ lineHeight: 21 }}>Open the link on this phone. It brings you back to Scriptr to choose a new password. Check your spam folder if it hasn't arrived in a few minutes.</T>
        </View>
      </AuthScreen>
    );

  return (
    <AuthScreen
      title="Reset your password"
      subtitle="We'll email you a link that opens Scriptr, where you choose a new one."
      footer={
        <>
          <PrimaryButton label="Send reset link" busy={busy} disabled={busy || !email} onPress={submit} />
          <FooterLink prompt="Remembered it?" action="Log in" onPress={() => router.replace("/sign-in")} />
        </>
      }
    >
      <FormError message={error} />
      <Field label="Email" placeholder="you@example.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" value={email} onChangeText={setEmail} onSubmitEditing={submit} autoFocus />
    </AuthScreen>
  );
}
