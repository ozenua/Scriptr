"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Field, Input } from "@/components/ui";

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
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div>
        <h1 className="font-serif text-2xl">Welcome back</h1>
        <p className="mt-1 text-sm text-muted">Log in to your journal.</p>
      </div>
      {params.get("deleted") ? <Alert tone="ok">Your account and data have been deleted.</Alert> : null}
      {params.get("reset") ? <Alert tone="ok">Password updated. Log in with your new password.</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <div className="flex justify-end text-sm">
        <Link href="/forgot-password" className="text-accent hover:underline">Forgot password?</Link>
      </div>
      <Button type="submit" variant="primary" className="w-full" disabled={busy}>
        {busy ? "Logging in…" : "Log in"}
      </Button>
      <p className="text-center text-sm text-muted">
        New here? <Link href={params.get("next")?.startsWith("/") ? `/signup?next=${encodeURIComponent(params.get("next")!)}` : "/signup"} className="text-accent hover:underline">Create an account</Link>
      </p>
    </form>
  );
}
