"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Field, Input } from "@/components/ui";

export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email")).trim();
    setBusy(true);
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/auth/confirm?next=/reset-password`,
    });
    setBusy(false);
    if (error && error.status !== 429) return setError(error.message);
    setSent(true); // Same message whether or not the account exists.
  }

  if (sent)
    return (
      <div className="space-y-3">
        <h1 className="font-serif text-2xl">Check your email</h1>
        <p className="text-sm text-ink-2">If an account exists for that address, a reset link is on its way. The link expires after an hour.</p>
        <Link href="/login" className="text-sm text-accent hover:underline">Back to log in</Link>
      </div>
    );

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <h1 className="font-serif text-2xl">Reset your password</h1>
        <p className="mt-1 text-sm text-muted">We&apos;ll email you a secure link.</p>
      </div>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Button type="submit" variant="primary" className="w-full" disabled={busy}>
        {busy ? "Sending…" : "Send reset link"}
      </Button>
      <p className="text-center text-sm"><Link href="/login" className="text-accent hover:underline">Back to log in</Link></p>
    </form>
  );
}
