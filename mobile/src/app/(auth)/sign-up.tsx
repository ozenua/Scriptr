import { router } from "expo-router";
import { useState } from "react";
import { AuthScreen, Field, FooterLink, FormError } from "~/components/auth-form";
import { acceptance, AgreeRow } from "~/components/legal";
import { PrimaryButton } from "~/components/ui";
import { supabase } from "~/lib/supabase";

export default function SignUp() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);

  async function submit() {
    if (!name.trim()) return setError("Please enter your name.");
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    if (!agreed) return setError("Please agree to the Terms of Use and Privacy Policy.");
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: name.trim(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...acceptance() },
        // The confirmation link opens the web app, which confirms the account.
        emailRedirectTo: `${process.env.EXPO_PUBLIC_API_URL ?? ""}/auth/confirm?next=/home`,
      },
    });
    setBusy(false);
    if (error) return setError(error.message);
    if (data.user && data.user.identities?.length === 0) return setError("An account with this email already exists. Try logging in.");
    if (!data.session) setSent(true);
  }

  if (sent)
    return (
      <AuthScreen
        title="Check your email"
        subtitle={`We sent a confirmation link to ${email.trim()}. Open it, then come back and log in.`}
        footer={<PrimaryButton label="Back to log in" onPress={() => router.replace("/sign-in")} />}
      >
        {null}
      </AuthScreen>
    );

  return (
    <AuthScreen
      title="Create your journal"
      subtitle="A quiet place for sermons, study and everything the Word stirs up."
      footer={
        <>
          <PrimaryButton label="Create account" busy={busy} disabled={busy} onPress={submit} />
          <FooterLink prompt="Already have an account?" action="Log in" onPress={() => router.replace("/sign-in")} />
        </>
      }
    >
      <FormError message={error} />
      <Field label="Full name" placeholder="What should we call you?" autoCapitalize="words" autoComplete="name" textContentType="name" value={name} onChangeText={setName} />
      <Field label="Email" placeholder="you@example.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" value={email} onChangeText={setEmail} />
      <Field label="Password" placeholder="Create a password" password hint="At least 8 characters." autoComplete="new-password" textContentType="newPassword" value={password} onChangeText={setPassword} />
      <AgreeRow agreed={agreed} onToggle={() => setAgreed((a) => !a)} />
    </AuthScreen>
  );
}
