"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Field, Input } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { LEGAL_VERSION } from "@/lib/legal";

export default function SignupPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const fullName = String(f.get("name")).trim();
    const email = String(f.get("email")).trim();
    const password = String(f.get("password"));
    if (!fullName) return setError("Please enter your name.");
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    if (!f.get("agree")) return setError("Please agree to the Terms of Use and Privacy Policy.");
    setBusy(true);
    setError(null);
    // Keep where they were headed (e.g. a friend's invite link) through sign-up and email confirmation.
    const raw = new URLSearchParams(location.search).get("next");
    const next = raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/home";
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, terms_version: LEGAL_VERSION, terms_accepted_at: new Date().toISOString() },
        emailRedirectTo: `${location.origin}/auth/confirm?next=${encodeURIComponent(next)}`,
      },
    });
    setBusy(false);
    if (error) return setError(error.message);
    // Supabase returns a user with no identities when the email is already registered.
    if (data.user && data.user.identities?.length === 0) return setError("An account with this email already exists. Try logging in.");
    if (data.session) {
      router.replace(next);
      router.refresh();
    } else router.replace(`/check-email?email=${encodeURIComponent(email)}`);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-5" noValidate>
      <div>
        <h1>Create your journal</h1>
        <p className="mt-2 text-base text-ink-secondary">A quiet place for sermons, study and everything the Word stirs up.</p>
      </div>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label="Full name" htmlFor="name">
        <Input id="name" name="name" autoComplete="name" placeholder="What should we call you?" required />
      </Field>
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
      </Field>
      <Field label="Password" htmlFor="password" hint="At least 8 characters.">
        <PasswordInput id="password" name="password" autoComplete="new-password" minLength={8} placeholder="Create a password" required />
      </Field>
      <label className="flex items-start gap-3 text-[15px]! font-normal! leading-6">
        <input type="checkbox" name="agree" required className="mt-1 size-5 shrink-0 accent-[var(--color-inverse)]" />
        <span>
          I agree to the <Link href="/terms" target="_blank" className="font-medium text-ink underline">Terms of Use</Link>, including no
          tolerance for abusive content, and the <Link href="/privacy" target="_blank" className="font-medium text-ink underline">Privacy Policy</Link>.
        </span>
      </label>
      <div className="mt-auto space-y-4 pt-6">
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </Button>
        <p className="text-center text-sm text-ink-secondary">
          Already have an account? <Link href="/login" className="ml-1 font-medium text-ink hover:underline">Log in</Link>
        </p>
      </div>
    </form>
  );
}
