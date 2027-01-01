"use client";

import { useEffect, useState } from "react";

/**
 * Where the app's password-reset email lands: hands the one-time code back to the Scriptr app.
 * Only the PKCE code goes on (useless without the secret on the phone that asked), and only to the app itself:
 * scriptr://, or Expo Go running this project (exp://u.expo.dev/<project>) or a local dev server.
 */
const EXPO_PROJECT = "ce45d0b4-85c5-4b01-b3ee-94912ca05763";
const allowed = (to: string) =>
  to.startsWith("scriptr://") ||
  to.startsWith(`exp://u.expo.dev/${EXPO_PROJECT}`) ||
  /^exp:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(to);

export default function OpenApp() {
  const [target, setTarget] = useState<string | null>(null);
  const [bad, setBad] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const h = new URLSearchParams(location.hash.slice(1));
    const to = q.get("to") ?? "scriptr://reset";
    if (!allowed(to)) return setBad(true);
    const out = new URLSearchParams();
    const code = q.get("code");
    const err = q.get("error_description") ?? h.get("error_description");
    if (code) out.set("code", code);
    else out.set("error_description", err ?? "missing code");
    const url = `${to}${to.includes("?") ? "&" : "?"}${out}`;
    setTarget(url);
    location.replace(url);
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6 text-center">
      <h1 className="text-[28px] font-bold">{bad ? "Open Scriptr to reset" : "Opening Scriptr…"}</h1>
      <p className="text-ink-2">
        {bad
          ? "This link can only be opened by the Scriptr app. Ask for a new one from the app's log-in screen."
          : "Open this link on the phone where you asked for it. If Scriptr doesn't open, tap the button."}
      </p>
      {target ? (
        <a href={target} className="mx-auto mt-2 rounded-2xl bg-inverse px-6 py-4 text-lg font-medium text-on-inverse">Open Scriptr</a>
      ) : null}
      <p className="text-sm text-muted">Using the website? <a className="underline" href="/forgot-password">Reset it here instead</a>.</p>
    </main>
  );
}
