"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, Input, Textarea, cx, inputClass } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm";
import { useCloseDrawer } from "@/components/drawer";
import {
  createChallenge,
  deleteChallenge,
  deleteGroup,
  leaveGroup,
  newGroupCode,
  removeMember,
  setMemberRole,
  unshareNote,
  updateGroup,
} from "@/app/actions/community";
import { describeChallenge, type ChallengeKind } from "@/lib/community/challenges";
import { addDays } from "@/lib/progress/compute";

function useAction() {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: true } | { error: string } | object>, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r && "error" in r) return setError((r as { error: string }).error);
      // Refresh first: \`after\` may close a drawer, which unmounts this form.
      router.refresh();
      after?.();
    });
  return { busy, error, run, router };
}

export function NewInviteLink({ groupId }: { groupId: string }) {
  const [open, setOpen] = useState(false);
  const { busy, run } = useAction();
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Make a new link</Button>
      <ConfirmDialog
        open={open}
        title="Replace the invite link?"
        body="The current link and code will stop working. People already in the group stay in it."
        confirmLabel="Make new link"
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() => run(() => newGroupCode(groupId), () => setOpen(false))}
      />
    </>
  );
}

const KINDS: { kind: ChallengeKind; label: string; hint: string }[] = [
  { kind: "weekly_days", label: "Days each week", hint: "Everyone studies a set number of days, every week of the challenge." },
  { kind: "active_days", label: "Days in total", hint: "Show up on a number of different days before the end." },
  { kind: "notes", label: "Notes in total", hint: "Write a number of notes before the end." },
];

export function ChallengeForm({ groupId, today }: { groupId: string; today: string }) {
  const [kind, setKind] = useState<ChallengeKind>("weekly_days");
  const [target, setTarget] = useState(5);
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(addDays(today, 27));
  const [title, setTitle] = useState("");
  const { busy, error, run } = useAction();
  const close = useCloseDrawer();
  const preview = end >= start ? describeChallenge({ kind, target, start_date: start, end_date: end }) : "";
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createChallenge(groupId, { title: title || preview, kind, target, start, end }), () => {
          setTitle("");
          close();
        });
      }}
    >
      {error ? <Alert tone="error">{error}</Alert> : null}
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink-2">Kind of challenge</legend>
        <div className="grid gap-2">
          {KINDS.map((k) => (
            <label key={k.kind} className={cx("cursor-pointer rounded-2xl border p-4 text-sm", kind === k.kind ? "border-accent bg-accent-soft" : "border-line hover:bg-sunken")}>
              <input
                type="radio"
                name="kind"
                value={k.kind}
                checked={kind === k.kind}
                onChange={() => {
                  setKind(k.kind);
                  setTarget(k.kind === "weekly_days" ? 5 : k.kind === "active_days" ? 20 : 10);
                }}
                className="sr-only"
              />
              <span className="block font-medium">{k.label}</span>
              <span className="mt-0.5 block text-xs text-muted">{k.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
        <Field label={kind === "weekly_days" ? "Days a week" : kind === "active_days" ? "Days" : "Notes"} htmlFor="ch-target">
          {kind === "weekly_days" ? (
            <select id="ch-target" className={inputClass} value={target} onChange={(e) => setTarget(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          ) : (
            <Input id="ch-target" type="number" min={1} max={1000} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
          )}
        </Field>
        <Field label="Starts" htmlFor="ch-start">
          <Input id="ch-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Ends" htmlFor="ch-end">
          <Input id="ch-end" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
      <Field label="Name" htmlFor="ch-title" hint={preview ? `Leave blank to use “${preview}”.` : undefined}>
        <Input id="ch-title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder={preview} />
      </Field>
      <Button type="submit" variant="primary" disabled={busy} className="w-full">{busy ? "Starting…" : "Start challenge"}</Button>
    </form>
  );
}

export function DeleteChallengeButton({ groupId, challengeId, title }: { groupId: string; challengeId: string; title: string }) {
  const [open, setOpen] = useState(false);
  const { busy, run } = useAction();
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Remove</Button>
      <ConfirmDialog
        open={open}
        title={`Remove “${title}”?`}
        body="The challenge and its standings disappear for everyone. Nobody's own progress or badges change."
        confirmLabel="Remove challenge"
        tone="danger"
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() => run(() => deleteChallenge(groupId, challengeId), () => setOpen(false))}
      />
    </>
  );
}

export function MemberControls({ groupId, userId, name, role, canManage, canSetRoles }: { groupId: string; userId: string; name: string; role: string; canManage: boolean; canSetRoles: boolean }) {
  const [open, setOpen] = useState(false);
  const { busy, error, run } = useAction();
  if (role === "owner" || !canManage) return null;
  return (
    <div className="flex items-center gap-1">
      {canSetRoles ? (
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => setMemberRole(groupId, userId, role === "admin" ? "member" : "admin"))}>
          {role === "admin" ? "Remove admin" : "Make admin"}
        </Button>
      ) : null}
      {canSetRoles || role === "member" ? (
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setOpen(true)}>Remove</Button>
      ) : null}
      {error ? <span className="text-xs text-danger">{error}</span> : null}
      <ConfirmDialog
        open={open}
        title={`Remove ${name} from the group?`}
        body="They'll lose access to the group, its challenges and shared notes. Notes they shared are withdrawn. They can rejoin with an invite link."
        confirmLabel="Remove"
        tone="danger"
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() => run(() => removeMember(groupId, userId), () => setOpen(false))}
      />
    </div>
  );
}

export function UnshareButton({ groupId, noteId, mine }: { groupId: string; noteId: string; mine: boolean }) {
  const { busy, run } = useAction();
  return (
    <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => unshareNote(groupId, noteId))}>
      {mine ? "Stop sharing" : "Remove"}
    </Button>
  );
}

export function GroupSettings({ groupId, name, description, isOwner }: { groupId: string; name: string; description: string; isOwner: boolean }) {
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const { busy, error, run, router } = useAction();
  return (
    <div className="space-y-6">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run(() => updateGroup(groupId, String(f.get("name")), String(f.get("description"))));
        }}
      >
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Field label="Group name" htmlFor="g-name"><Input id="g-name" name="name" defaultValue={name} maxLength={80} /></Field>
        <Field label="Description" htmlFor="g-desc"><Textarea id="g-desc" name="description" defaultValue={description} rows={2} maxLength={500} /></Field>
        <Button type="submit" disabled={busy}>Save</Button>
      </form>
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={() => setLeaveOpen(true)}>Leave group</Button>
        {isOwner ? <Button variant="danger" onClick={() => setDelOpen(true)}>Delete group</Button> : null}
      </div>
      <ConfirmDialog
        open={leaveOpen}
        title="Leave this group?"
        body={isOwner ? "Ownership passes to an admin, or the longest-standing member. Notes you shared are withdrawn." : "Notes you shared with the group are withdrawn. You can rejoin with an invite link."}
        confirmLabel="Leave"
        busy={busy}
        onCancel={() => setLeaveOpen(false)}
        onConfirm={() => run(() => leaveGroup(groupId), () => router.push("/community"))}
      />
      <ConfirmDialog
        open={delOpen}
        title="Delete this group for everyone?"
        body="The group, its challenges and its shared-note list are deleted for all members. This can't be undone. Everyone's own notes, progress and badges are kept."
        confirmLabel="Delete group"
        tone="danger"
        busy={busy}
        onCancel={() => setDelOpen(false)}
        onConfirm={() => run(() => deleteGroup(groupId), () => router.push("/community"))}
      />
    </div>
  );
}

/** Member-only leave button (admins and owners use GroupSettings). */
export function LeaveGroupButton({ groupId }: { groupId: string }) {
  const [open, setOpen] = useState(false);
  const { busy, run, router } = useAction();
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Leave group</Button>
      <ConfirmDialog
        open={open}
        title="Leave this group?"
        body="Notes you shared with the group are withdrawn. You can rejoin with an invite link."
        confirmLabel="Leave"
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() => run(() => leaveGroup(groupId), () => router.push("/community"))}
      />
    </>
  );
}
