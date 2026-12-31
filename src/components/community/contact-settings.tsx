"use client";

import { Users } from "lucide-react";
import { SettingsSection } from "@/components/settings-section";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, Input, cx } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm";
import { newFriendCode, updateContactSettings } from "@/app/actions/community";
import { formatPhone } from "@/lib/community/phone";
import { CopyLink } from "./copy-link";

export function ContactSettings(props: { phone: string | null; findByEmail: boolean; findByPhone: boolean; friendCode: string }) {
  const [phone, setPhone] = useState(props.phone ? formatPhone(props.phone) : "");
  const [byEmail, setByEmail] = useState(props.findByEmail);
  const [byPhone, setByPhone] = useState(props.findByPhone);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [busy, start] = useTransition();
  const router = useRouter();

  const save = (patch: Parameters<typeof updateContactSettings>[0], ok: string) =>
    start(async () => {
      const r = await updateContactSettings(patch);
      if ("error" in r) return setMsg({ tone: "error", text: r.error });
      if ("phone" in patch) setPhone(r.data?.phone ? formatPhone(r.data.phone) : "");
      setMsg({ tone: "ok", text: ok });
    });

  return (
    <SettingsSection
      id="contact"
      title="What others can see"
      icon={<Users />}
      status={msg ? <span className={cx("text-xs", msg.tone === "ok" ? "text-ok" : "text-danger")} role="status">{msg.text}</span> : null}
    >
      <div className="space-y-5 p-5">

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save({ phone }, phone.trim() ? "Phone number saved" : "Phone number removed");
        }}
      >
        <div className="flex-1">
          <Field label="Phone number" htmlFor="phone" hint="Optional. Include your country code. Friends who have your number can find you; it's never shown to anyone.">
            <Input id="phone" type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234 801 234 5678" />
          </Field>
        </div>
        <Button type="submit" disabled={busy}>Save</Button>
      </form>

      <div className="space-y-2">
        <Switch
          label="Let people who know my email find me"
          checked={byEmail}
          onChange={(v) => {
            setByEmail(v);
            save({ find_by_email: v }, v ? "People can find you by email" : "Email search turned off");
          }}
        />
        <Switch
          label="Let people who know my phone number find me"
          checked={byPhone}
          disabled={!props.phone && !phone}
          onChange={(v) => {
            setByPhone(v);
            save({ find_by_phone: v }, v ? "People can find you by phone" : "Phone search turned off");
          }}
        />
        <p className="text-xs text-muted">Only exact matches are found. Nobody can browse or search by name.</p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-ink-2">Your invite link</p>
        <CopyLink path={`/community/invite/${props.friendCode}`} label="Your invite link" shareText="Join me on Scriptr — let's keep each other consistent in the Word." />
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted">Anyone with this link can add you as a friend.</p>
          <Button size="sm" variant="ghost" onClick={() => setResetOpen(true)}>Make a new link</Button>
        </div>
      </div>
      {msg?.tone === "error" ? <Alert tone="error">{msg.text}</Alert> : null}
      </div>

      <ConfirmDialog
        open={resetOpen}
        title="Replace your invite link?"
        body="Your current link and code stop working. Friends you already have stay friends."
        confirmLabel="Make new link"
        busy={busy}
        onCancel={() => setResetOpen(false)}
        onConfirm={() =>
          start(async () => {
            await newFriendCode();
            setResetOpen(false);
            router.refresh();
          })
        }
      />
    </SettingsSection>
  );
}

function Switch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={cx("flex items-center justify-between gap-4 py-1.5", disabled ? "opacity-60" : "cursor-pointer")}>
      <span className="text-[15px]">{label}</span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="h-7 w-12 rounded-full bg-ink-faint transition-colors peer-checked:bg-ok peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2" aria-hidden />
        <span className="absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" aria-hidden />
      </span>
    </label>
  );
}
