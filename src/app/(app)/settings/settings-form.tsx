"use client";

import { useEffect, useState, useTransition } from "react";
import { usePrefs } from "@/components/prefs";
import { loadVersions, type Version } from "@/components/scripture/bible-client";
import { deleteAccount, signOut, updatePreferences, updateProfile } from "@/app/actions/settings";
import { createClient } from "@/lib/supabase/client";
import { ConfirmDialog } from "@/components/confirm";
import { deleteAllInsights } from "@/app/actions/ai";
import { audioUsage, deleteAllRecordings } from "@/app/actions/audio";
import { PLAYBACK_RATES } from "@/lib/audio/config";
import { updateProgressSettings } from "@/app/actions/progress";
import { normalizeProgressPrefs } from "@/lib/progress/prefs";
import { Alert, Button, Field, Input, cx, inputClass } from "@/components/ui";
import type { Preferences } from "@/lib/types";

export function SettingsForm({ fullName, email, contact }: { fullName: string; email: string; contact?: React.ReactNode }) {
  const { prefs, setPrefs } = usePrefs();
  const [versions, setVersions] = useState<Version[]>([]);
  const [defaultId, setDefaultId] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string; section: string } | null>(null);
  const [, start] = useTransition();
  const [delOpen, setDelOpen] = useState(false);
  const [delText, setDelText] = useState("");
  const [delErr, setDelErr] = useState<string | null>(null);
  const [delBusy, startDel] = useTransition();
  const [aiDelOpen, setAiDelOpen] = useState(false);
  const [aiDelBusy, startAiDel] = useTransition();
  const [usage, setUsage] = useState<{ bytes: number; recordings: number } | null>(null);
  const [audioDelOpen, setAudioDelOpen] = useState(false);
  const [audioDelBusy, startAudioDel] = useTransition();
  useEffect(() => {
    audioUsage().then(setUsage).catch(() => setUsage(null));
  }, []);

  useEffect(() => {
    loadVersions().then((v) => {
      setVersions(v.versions ?? []);
      setDefaultId(v.defaultId);
    });
  }, []);

  const save = (patch: Partial<Preferences>, section: string) => {
    setPrefs(patch);
    start(async () => {
      const r = await updatePreferences(patch);
      setMsg("error" in r && r.error ? { tone: "error", text: r.error, section } : { tone: "ok", text: "Saved", section });
      setTimeout(() => setMsg((m) => (m?.section === section ? null : m)), 2000);
    });
  };
  const pp = normalizeProgressPrefs(prefs.progress_preferences);
  const saveProgress = (patch: { weeklyGoal?: number; weekStart?: 0 | 1 }) => {
    setPrefs({ progress_preferences: { ...prefs.progress_preferences, ...patch } });
    start(async () => {
      const r = await updateProgressSettings(patch);
      setMsg("error" in r && r.error ? { tone: "error", text: r.error, section: "progress" } : { tone: "ok", text: "Saved", section: "progress" });
      setTimeout(() => setMsg((m) => (m?.section === "progress" ? null : m)), 2000);
    });
  };
  const ep = prefs.editor_preferences;
  const ai = prefs.ai_preferences;
  const timezones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [prefs.timezone];
  const status = (section: string) =>
    msg?.section === section ? <span className={cx("text-xs", msg.tone === "ok" ? "text-ok" : "text-danger")} role="status">{msg.text}</span> : null;

  return (
    <div className="space-y-10">
      <Section title="Account" status={status("account")}>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get("name"));
            start(async () => {
              const r = await updateProfile(name);
              setMsg("error" in r && r.error ? { tone: "error", text: r.error, section: "account" } : { tone: "ok", text: "Name updated", section: "account" });
            });
          }}
        >
          <div className="flex-1"><Field label="Full name" htmlFor="name"><Input id="name" name="name" defaultValue={fullName} /></Field></div>
          <Button type="submit">Save</Button>
        </form>
        <EmailForm email={email} />
        <PasswordForm />
      </Section>

      {contact}

      <Section title="Appearance" status={status("appearance")}>
        <Segmented
          label="Theme"
          value={prefs.theme}
          options={[["light", "Light"], ["dark", "Dark"], ["system", "System"]]}
          onChange={(v) => save({ theme: v as Preferences["theme"] }, "appearance")}
        />
      </Section>

      <Section title="Bible" status={status("bible")}>
        <Field label="Default translation" htmlFor="bible" hint={versions.length ? "Freely licensed translations from the Free Use Bible API. NIV, ESV and NKJV aren't available." : "Translations load when you're online."}>
          <select id="bible" value={versions.some((v) => v.id === prefs.default_bible_version) ? prefs.default_bible_version! : defaultId} onChange={(e) => save({ default_bible_version: e.target.value }, "bible")} className={cx(inputClass, "h-10")} disabled={!versions.length}>
            {versions.map((v) => <option key={v.id} value={v.id}>{v.abbreviation} · {v.name}</option>)}
          </select>
        </Field>
        <Segmented
          label="Scripture display in notes"
          hint="Clicking a reference always opens the full passage."
          value={prefs.scripture_display_mode}
          options={[["hidden", "Reference only"], ["compact", "Short preview"], ["full", "Full passage"]]}
          onChange={(v) => save({ scripture_display_mode: v as Preferences["scripture_display_mode"] }, "bible")}
        />
      </Section>

      <Section title="Editor" status={status("editor")}>
        <Segmented label="Font size" value={ep.fontSize ?? "md"} options={[["sm", "Small"], ["md", "Medium"], ["lg", "Large"]]} onChange={(v) => save({ editor_preferences: { ...ep, fontSize: v as "md" } }, "editor")} />
        <Segmented label="Line spacing" value={ep.lineSpacing ?? "relaxed"} options={[["normal", "Compact"], ["relaxed", "Comfortable"], ["loose", "Airy"]]} onChange={(v) => save({ editor_preferences: { ...ep, lineSpacing: v as "relaxed" } }, "editor")} />
        <Segmented label="Default note type" value={ep.defaultNoteType ?? "sermon"} options={[["sermon", "Sermon"], ["study", "Bible study"]]} onChange={(v) => save({ editor_preferences: { ...ep, defaultNoteType: v as "sermon" } }, "editor")} />
        <Field label="Timezone" htmlFor="tz" hint="Used for note dates and your timeline.">
          <select id="tz" value={prefs.timezone} onChange={(e) => save({ timezone: e.target.value }, "editor")} className={cx(inputClass, "h-10")}>
            {timezones.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Field>
      </Section>

      <Section title="AI assistance" status={status("ai")}>
        <p className="text-sm text-muted">
          Summaries and topic suggestions are made by Claude from your own notes. They&apos;re stored separately and never change your notes.
          When something runs automatically, the note&apos;s text is sent to Anthropic to generate it. You can always generate by hand instead.
        </p>
        <Toggle label="Suggest topics automatically while I write" checked={ai.autoTopics ?? true} onChange={(c) => save({ ai_preferences: { ...ai, autoTopics: c } }, "ai")} />
        <Toggle label="Summarise notes automatically while I write" checked={ai.autoSummaries ?? false} onChange={(c) => save({ ai_preferences: { ...ai, autoSummaries: c } }, "ai")} />
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button type="button" onClick={() => setAiDelOpen(true)}>Delete all AI insights</Button>
          <span className="text-xs text-muted">Removes every summary and suggestion. Your notes and topics stay.</span>
        </div>
        <ConfirmDialog
          open={aiDelOpen}
          title="Delete all AI insights?"
          body="Every AI summary and topic suggestion will be deleted. Your notes, series and topics aren't affected, and you can generate new insights at any time."
          confirmLabel="Delete insights"
          busy={aiDelBusy}
          onCancel={() => setAiDelOpen(false)}
          onConfirm={() =>
            startAiDel(async () => {
              try {
                await deleteAllInsights();
                setMsg({ tone: "ok", text: "AI insights deleted.", section: "ai" });
              } catch {
                setMsg({ tone: "error", text: "Couldn't delete AI insights. Try again.", section: "ai" });
              }
              setAiDelOpen(false);
            })
          }
        />
      </Section>

      <div id="progress" className="scroll-mt-20">
        <Section title="Progress" status={status("progress")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Weekly goal" htmlFor="weekly-goal" hint="How many days a week you'd like to study. Writing or editing a note counts.">
              <select id="weekly-goal" className={inputClass} value={pp.weeklyGoal} onChange={(e) => saveProgress({ weeklyGoal: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>{n === 7 ? "Every day" : `${n} ${n === 1 ? "day" : "days"} a week`}</option>
                ))}
              </select>
            </Field>
            <Field label="Weeks start on" htmlFor="week-start">
              <select id="week-start" className={inputClass} value={pp.weekStart} onChange={(e) => saveProgress({ weekStart: e.target.value === "0" ? 0 : 1 })}>
                <option value={1}>Monday</option>
                <option value={0}>Sunday</option>
              </select>
            </Field>
          </div>
          <p className="text-sm text-muted">Your streak and badges come from the days you write or edit notes. Deleting a note never takes them away.</p>
        </Section>
      </div>

      <Section title="Audio" status={status("audio")}>
        <Field label="Playback speed" htmlFor="playback-rate" hint="Used when you play recordings. You can also change it on any recording.">
          <select
            id="playback-rate"
            className={inputClass}
            value={prefs.audio_preferences?.playbackRate ?? 1}
            onChange={(e) => save({ audio_preferences: { ...prefs.audio_preferences, playbackRate: Number(e.target.value) } }, "audio")}
          >
            {PLAYBACK_RATES.map((r) => (
              <option key={r} value={r}>{r}×</option>
            ))}
          </select>
        </Field>
        <p className="text-sm text-muted">
          {usage
            ? `${usage.recordings} ${usage.recordings === 1 ? "recording" : "recordings"} using ${(usage.bytes / 1024 / 1024).toFixed(1)} MB. Recordings are private to you.`
            : "Recordings are private to you."}{" "}
          Transcription uses Cloudflare Workers AI; the audio is sent there only when you choose Transcribe.
        </p>
        {usage && usage.recordings > 0 ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={() => setAudioDelOpen(true)}>Delete all recordings</Button>
            <span className="text-xs text-muted">Deletes the audio and transcripts. Your notes stay, including text you added from transcripts.</span>
          </div>
        ) : null}
        <ConfirmDialog
          open={audioDelOpen}
          title="Delete all recordings?"
          body="Every recording and transcript will be permanently deleted. This can't be undone. Your notes aren't affected."
          confirmLabel="Delete recordings"
          busy={audioDelBusy}
          onCancel={() => setAudioDelOpen(false)}
          onConfirm={() =>
            startAudioDel(async () => {
              const r = await deleteAllRecordings();
              setMsg(r.ok ? { tone: "ok", text: "Recordings deleted.", section: "audio" } : { tone: "error", text: r.error, section: "audio" });
              setUsage(await audioUsage().catch(() => null));
              setAudioDelOpen(false);
            })
          }
        />
      </Section>

      <Section title="Privacy & data">
        <p className="text-sm text-muted">Your notes are private. Nothing is shared or published unless you choose to.</p>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export" className="inline-flex h-10 items-center rounded-md border border-line-strong px-4 text-sm font-medium hover:bg-surface-2">Export my data (JSON)</a>
          <form action={signOut}><Button type="submit">Log out</Button></form>
        </div>
        <div className="rounded-lg border border-danger/30 p-4">
          <h3 className="font-medium text-danger">Delete account</h3>
          <p className="mt-1 text-sm text-ink-2">Permanently deletes your account, notes, series, topics and history immediately. This can&apos;t be undone. Export your data first if you want a copy.</p>
          <Button variant="danger" className="mt-3" onClick={() => setDelOpen(true)}>Delete my account</Button>
        </div>
      </Section>

      <ConfirmDialog
        open={delOpen}
        title="Delete your account?"
        confirmLabel="Delete everything"
        busy={delBusy}
        onCancel={() => { setDelOpen(false); setDelErr(null); }}
        onConfirm={() => startDel(async () => { const r = await deleteAccount(delText); if (r?.error) setDelErr(r.error); })}
        body={<>Type <strong>{email}</strong> to confirm.</>}
      >
        <div className="mt-3 space-y-2">
          <label htmlFor="del-confirm" className="sr-only">Your email</label>
          <Input id="del-confirm" value={delText} onChange={(e) => setDelText(e.target.value)} autoComplete="off" />
          {delErr ? <p className="text-sm text-danger">{delErr}</p> : null}
        </div>
      </ConfirmDialog>
    </div>
  );
}

function EmailForm({ email }: { email: string }) {
  const [state, setState] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const next = String(new FormData(e.currentTarget).get("email")).trim();
        if (next === email) return;
        const { error } = await createClient().auth.updateUser({ email: next }, { emailRedirectTo: `${location.origin}/auth/confirm?next=/settings` });
        setState(error ? { tone: "error", text: error.message } : { tone: "ok", text: "Check both inboxes to confirm the change." });
      }}
    >
      <div className="flex-1">
        <Field label="Email" htmlFor="email" error={state?.tone === "error" ? state.text : null} hint={state?.tone === "ok" ? state.text : undefined}>
          <Input id="email" name="email" type="email" defaultValue={email} />
        </Field>
      </div>
      <Button type="submit">Change</Button>
    </form>
  );
}

function PasswordForm() {
  const [state, setState] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const pw = String(new FormData(form).get("password"));
        if (pw.length < 8) return setState({ tone: "error", text: "Use at least 8 characters." });
        const { error } = await createClient().auth.updateUser({ password: pw });
        setState(error ? { tone: "error", text: error.message } : { tone: "ok", text: "Password updated." });
        if (!error) form.reset();
      }}
    >
      <div className="flex items-end gap-2">
        <div className="flex-1"><Field label="New password" htmlFor="password"><Input id="password" name="password" type="password" autoComplete="new-password" /></Field></div>
        <Button type="submit">Update</Button>
      </div>
      {state ? <Alert tone={state.tone}>{state.text}</Alert> : null}
    </form>
  );
}

function Section({ title, status, children }: { title: string; status?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3 border-b border-line pb-2">
        <h2 className="font-serif text-xl">{title}</h2>
        {status}
      </div>
      {children}
    </section>
  );
}

function Segmented({ label, hint, value, options, onChange }: { label: string; hint?: string; value: string; options: string[][]; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink-2">{label}</legend>
      <div className="inline-flex flex-wrap rounded-md border border-line-strong p-0.5">
        {options.map(([v, l]) => (
          <label key={v} className={cx("cursor-pointer rounded px-3 py-1.5 text-sm has-focus-visible:ring-2 has-focus-visible:ring-accent", value === v ? "bg-surface-2 font-medium" : "text-muted hover:text-ink")}>
            <input type="radio" className="sr-only" name={label} value={v} checked={value === v} onChange={() => onChange(v)} />
            {l}
          </label>
        ))}
      </div>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </fieldset>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (c: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-line bg-surface px-4 py-3">
      <span className="text-sm">{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[var(--accent)]" />
    </label>
  );
}
