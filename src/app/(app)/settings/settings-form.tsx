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
import Link from "next/link";
import { BookOpen, ChevronRight, Download, Flame, Lock, LogOut, Mic, Sparkles, Sun, Trash2, Type, User } from "lucide-react";
import { OpenSectionFromHash, SettingsGroup, SettingsSection as Section } from "@/components/settings-section";
import { Alert, Button, Field, Input, cx, inputClass, rowClass } from "@/components/ui";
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
    <div className="space-y-3">
      <OpenSectionFromHash />
      <SettingsGroup>
      <Section title="Bible translation" icon={<BookOpen />} value={versions.find((v) => v.id === (prefs.default_bible_version ?? defaultId))?.abbreviation} status={status("bible")}>
        <Row
          label="Default translation"
          htmlFor="bible"
          hint={versions.length ? "Freely licensed translations from the Free Use Bible API. NIV, ESV and NKJV aren't available." : "Translations load when you're online."}
        >
          <select id="bible" value={versions.some((v) => v.id === prefs.default_bible_version) ? prefs.default_bible_version! : defaultId} onChange={(e) => save({ default_bible_version: e.target.value }, "bible")} className={selectClass} disabled={!versions.length}>
            {versions.map((v) => <option key={v.id} value={v.id}>{v.abbreviation} · {v.name}</option>)}
          </select>
        </Row>
        <Row label="Scripture display in notes" hint="Clicking a reference always opens the full passage.">
          <Segmented
            label="Scripture display in notes"
            value={prefs.scripture_display_mode}
            options={[["hidden", "Reference only"], ["compact", "Short preview"], ["full", "Full passage"]]}
            onChange={(v) => save({ scripture_display_mode: v as Preferences["scripture_display_mode"] }, "bible")}
          />
        </Row>
      </Section>
      <Section title="Appearance" icon={<Sun />} value={{ light: "Light", dark: "Dark", system: "System" }[prefs.theme]} status={status("appearance")}>
        <Row label="Theme">
          <Segmented
            label="Theme"
            value={prefs.theme}
            options={[["light", "Light"], ["dark", "Dark"], ["system", "System"]]}
            onChange={(v) => save({ theme: v as Preferences["theme"] }, "appearance")}
          />
        </Row>
      </Section>
      <Section title="Editor" icon={<Type />} value={{ sm: "Small", md: "Medium", lg: "Large" }[ep.fontSize ?? "md"]} status={status("editor")}>
        <Row label="Font size">
          <Segmented label="Font size" value={ep.fontSize ?? "md"} options={[["sm", "Small"], ["md", "Medium"], ["lg", "Large"]]} onChange={(v) => save({ editor_preferences: { ...ep, fontSize: v as "md" } }, "editor")} />
        </Row>
        <Row label="Line spacing">
          <Segmented label="Line spacing" value={ep.lineSpacing ?? "relaxed"} options={[["normal", "Compact"], ["relaxed", "Comfortable"], ["loose", "Airy"]]} onChange={(v) => save({ editor_preferences: { ...ep, lineSpacing: v as "relaxed" } }, "editor")} />
        </Row>
        <Row label="Default note type">
          <Segmented label="Default note type" value={ep.defaultNoteType ?? "sermon"} options={[["sermon", "Sermon"], ["study", "Bible study"]]} onChange={(v) => save({ editor_preferences: { ...ep, defaultNoteType: v as "sermon" } }, "editor")} />
        </Row>
        <Row label="Timezone" htmlFor="tz" hint="Used for note dates and your progress.">
          <select id="tz" value={prefs.timezone} onChange={(e) => save({ timezone: e.target.value }, "editor")} className={selectClass}>
            {timezones.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Row>
      </Section>
      <Section title="AI assistance" icon={<Sparkles />} status={status("ai")}>
        <Pad>
          <p className="text-sm text-muted">
            Summaries and tag suggestions are made by AI from your own notes. They&apos;re stored separately and never change your notes.
            To make one, the note&apos;s text is sent to Google&apos;s Gemini, or to Cloudflare Workers AI if Gemini is busy. When something runs automatically, that happens as you write. You can always generate by hand instead.
          </p>
        </Pad>
        <Toggle label="Suggest tags for study notes while I write" checked={ai.autoTopics ?? true} onChange={(c) => save({ ai_preferences: { ...ai, autoTopics: c } }, "ai")} />
        <Toggle label="Summarise notes automatically while I write" checked={ai.autoSummaries ?? false} onChange={(c) => save({ ai_preferences: { ...ai, autoSummaries: c } }, "ai")} />
        <Row label="Delete all AI insights" hint="Removes every summary and suggestion. Your notes and tags stay.">
          <Button type="button" size="sm" onClick={() => setAiDelOpen(true)}>Delete</Button>
        </Row>
        <ConfirmDialog
          open={aiDelOpen}
          title="Delete all AI insights?"
          body="Every AI summary and tag suggestion will be deleted. Your notes, series and tags aren't affected, and you can generate new insights at any time."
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
      <Section id="progress" title="Progress" icon={<Flame />} value={`${pp.weeklyGoal} days a week`} status={status("progress")}>
        <Row label="Weekly goal" htmlFor="weekly-goal" hint="How many days a week you'd like to study. Writing or editing a note counts.">
          <select id="weekly-goal" className={selectClass} value={pp.weeklyGoal} onChange={(e) => saveProgress({ weeklyGoal: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>{n === 7 ? "Every day" : `${n} ${n === 1 ? "day" : "days"} a week`}</option>
            ))}
          </select>
        </Row>
        <Row label="Weeks start on" htmlFor="week-start">
          <select id="week-start" className={selectClass} value={pp.weekStart} onChange={(e) => saveProgress({ weekStart: e.target.value === "0" ? 0 : 1 })}>
            <option value={1}>Monday</option>
            <option value={0}>Sunday</option>
          </select>
        </Row>
        <Pad>
          <p className="text-sm text-muted">Your streak and badges come from the days you write or edit notes. Deleting a note never takes them away.</p>
        </Pad>
      </Section>
      <Section title="Audio" icon={<Mic />} status={status("audio")}>
        <Row label="Playback speed" htmlFor="playback-rate" hint="Used when you play recordings. You can also change it on any recording.">
          <select
            id="playback-rate"
            className={selectClass}
            value={prefs.audio_preferences?.playbackRate ?? 1}
            onChange={(e) => save({ audio_preferences: { ...prefs.audio_preferences, playbackRate: Number(e.target.value) } }, "audio")}
          >
            {PLAYBACK_RATES.map((r) => (
              <option key={r} value={r}>{r}×</option>
            ))}
          </select>
        </Row>
        <Pad>
          <p className="text-sm text-muted">
            {usage
              ? `${usage.recordings} ${usage.recordings === 1 ? "recording" : "recordings"} using ${(usage.bytes / 1024 / 1024).toFixed(1)} MB. Recordings are private to you.`
              : "Recordings are private to you."}{" "}
            Transcription uses Cloudflare Workers AI; the audio is sent there only when you choose Transcribe.
          </p>
        </Pad>
        {usage && usage.recordings > 0 ? (
          <Row label="Delete all recordings" hint="Deletes the audio and transcripts. Your notes stay, including text you added from transcripts.">
            <Button type="button" size="sm" onClick={() => setAudioDelOpen(true)}>Delete</Button>
          </Row>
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
      </SettingsGroup>

      <SettingsGroup>
      <Section id="account" title="Account" icon={<User />} status={status("account")}>
        <Pad>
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
        </Pad>
      </Section>

      {contact}





      <Section title="Privacy & data" icon={<Lock />}>
        <Pad>
          <p className="text-sm text-muted">Your notes are private. Nothing is shared or published unless you choose to.</p>
        </Pad>
        <LinkRow href="/api/export" label="Export my data (JSON)" icon={<Download className="size-5" aria-hidden />} external />
        <LinkRow href="/trash" label="Trash" hint="Deleted notes stay here for 30 days." icon={<Trash2 className="size-5" aria-hidden />} />
        <Pad>
          <p className="text-sm text-ink-2">Deleting your account permanently removes your notes, series, tags and history immediately. This can&apos;t be undone. Export your data first if you want a copy.</p>
        </Pad>
        <button type="button" onClick={() => setDelOpen(true)} className={cx(rowClass, "w-full text-left text-[15px] font-medium text-danger")}>
          <Trash2 className="size-5" aria-hidden /> Delete my account
        </button>
      </Section>
      </SettingsGroup>

      <SettingsGroup>
        <form action={signOut}>
          <button type="submit" className="flex min-h-14 w-full items-center gap-3 px-5 py-3.5 text-left text-base font-medium text-ink-secondary hover:bg-sunken/60">
            <LogOut className="size-5" aria-hidden /> Sign out
          </button>
        </form>
      </SettingsGroup>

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

const selectClass = cx(inputClass, "h-10 w-full rounded-xl text-sm sm:w-56");

/** Free content inside a section card. */
function Pad({ children }: { children: React.ReactNode }) {
  return <div className="space-y-4 px-5 py-4">{children}</div>;
}

/** Label on the left, control on the right; stacks on phones. */
function Row({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: React.ReactNode }) {
  const Label = htmlFor ? "label" : "p";
  return (
    <div className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <Label {...(htmlFor ? { htmlFor } : {})} className="block text-[15px] font-medium">{label}</Label>
        {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function LinkRow({ href, label, hint, icon, external }: { href: string; label: string; hint?: string; icon: React.ReactNode; external?: boolean }) {
  const inner = (
    <>
      <span className="text-ink-secondary">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
      <ChevronRight className="size-4 text-ink-faint" aria-hidden />
    </>
  );
  return external ? (
    <a href={href} className={rowClass}>{inner}</a>
  ) : (
    <Link href={href} className={rowClass}>{inner}</Link>
  );
}

function Segmented({ label, value, options, onChange }: { label: string; value: string; options: string[][]; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className="inline-flex flex-wrap rounded-full bg-sunken p-1">
        {options.map(([v, l]) => (
          <label
            key={v}
            className={cx(
              "cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors duration-[120ms] has-focus-visible:ring-2 has-focus-visible:ring-accent",
              value === v ? "bg-inverse text-on-inverse" : "text-ink-secondary hover:text-ink",
            )}
          >
            <input type="radio" className="sr-only" name={label} value={v} checked={value === v} onChange={() => onChange(v)} />
            {l}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (c: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4">
      <span className="text-[15px]">{label}</span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="h-7 w-12 rounded-full bg-ink-faint transition-colors peer-checked:bg-ok peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2" aria-hidden />
        <span className="absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" aria-hidden />
      </span>
    </label>
  );
}
