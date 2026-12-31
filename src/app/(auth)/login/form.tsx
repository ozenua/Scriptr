"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Field, Input } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(params.get("error"));
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithPassword({
      email: String(f.get("email")).trim(),
      password: String(f.get("password")),
    });
    setBusy(false);
    if (error) {
      setError(
        error.message.includes("Email not confirmed")
          ? "Please confirm your email first. Check your inbox for the verification link."
          : "That email and password don't match an account.",
      );
      return;
    }
    const next = params.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/home");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-5" noValidate>
      <div>
        <h1>Welcome back</h1>
        <p className="mt-2 text-base text-ink-secondary">Your notes, series and scriptures are where you left them.</p>
      </div>
      {params.get("deleted") ? <Alert tone="ok">Your account and data have been deleted.</Alert> : null}
      {params.get("reset") ? <Alert tone="ok">Password updated. Log in with your new password.</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
      </Field>
      <Field label="Password" htmlFor="password">
        <PasswordInput id="password" name="password" autoComplete="current-password" placeholder="Your password" required />
      </Field>
      <div className="-mt-1 flex justify-end text-sm">
        <Link href="/forgot-password" className="font-medium text-ink hover:underline">Forgot password?</Link>
      </div>
      <div className="mt-auto space-y-4 pt-6">
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </Button>
        <p className="text-center text-sm text-ink-secondary">
          New here? <Link href={params.get("next")?.startsWith("/") ? `/signup?next=${encodeURIComponent(params.get("next")!)}` : "/signup"} className="ml-1 font-medium text-ink hover:underline">Create a journal</Link>
        </p>
      </div>
    </form>
  );
}
