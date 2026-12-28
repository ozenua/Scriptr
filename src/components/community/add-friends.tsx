"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Contact, Search, UserPlus } from "lucide-react";
import { Alert, Button, Input } from "@/components/ui";
import { findPeople, requestFriend, type Match } from "@/app/actions/community";
import { Avatar } from "./avatar";
import { CopyLink } from "./copy-link";

type ContactsManager = { select: (props: string[], opts?: { multiple?: boolean }) => Promise<{ name?: string[]; email?: string[]; tel?: string[] }[]> };

const RELATION_LABEL: Record<Match["relation"], string> = {
  none: "",
  friend: "Already friends",
  requested: "Request sent",
  incoming: "Wants to be your friend",
};

export function AddFriends({ friendCode, hasPhone }: { friendCode: string; hasPhone: boolean }) {
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const [sent, setSent] = useState<Record<string, string>>({});
  const [contacts, setContacts] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setContacts("contacts" in navigator && "ContactsManager" in window);
  }, []);

  const lookup = (emails: string[], phones: string[], checked?: number) =>
    start(async () => {
      setError(null);
      const r = await findPeople({ emails, phones });
      if ("error" in r) return setError(r.error);
      setMatches(r.data ?? []);
      if (checked !== undefined) setNote(`Checked ${checked} ${checked === 1 ? "contact" : "contacts"}: ${r.data?.length ? `${r.data.length} on Scriptr.` : "none are on Scriptr yet."} Nothing from your contacts is saved.`);
      else setNote(r.data?.length ? null : "No one found. They may not have joined yet, or they've turned off being found this way. Send them your invite link instead.");
    });

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const v = q.trim();
    if (!v) return;
    if (v.includes("@")) lookup([v], []);
    else if (/\d{6,}/.test(v.replace(/\D/g, ""))) lookup([], [v]);
    else setError("Enter a full email address or phone number.");
  };

  const pickContacts = async () => {
    try {
      const picked = await (navigator as unknown as { contacts: ContactsManager }).contacts.select(["name", "email", "tel"], { multiple: true });
      const emails = picked.flatMap((c) => c.email ?? []);
      const phones = picked.flatMap((c) => c.tel ?? []);
      if (!emails.length && !phones.length) return;
      lookup(emails.slice(0, 50), phones.slice(0, 50), picked.length);
    } catch {
      /* user closed the picker */
    }
  };

  const add = (m: Match) =>
    start(async () => {
      const r = await requestFriend(m.id);
      if ("error" in r) return setError(r.error);
      setSent((s) => ({ ...s, [m.id]: r.data === "accepted" ? "You're now friends" : "Request sent" }));
      router.refresh();
    });

  return (
    <div className="space-y-6">
      <form onSubmit={search} className="space-y-2" role="search">
        <label htmlFor="find-friend" className="text-sm font-medium text-ink-2">Find by email or phone number</label>
        <div className="flex gap-2">
          <Input id="find-friend" value={q} onChange={(e) => setQ(e.target.value)} placeholder="name@example.com or +234 801 234 5678" autoComplete="off" inputMode="email" />
          <Button type="submit" disabled={busy || !q.trim()}>
            <Search className="size-4" /> Find
          </Button>
        </div>
        {!hasPhone ? <p className="text-xs text-muted">Add your own number in Settings so local numbers (without a country code) can be matched.</p> : null}
      </form>

      {contacts ? (
        <Button type="button" onClick={pickContacts} disabled={busy}>
          <Contact className="size-4" /> Pick from contacts
        </Button>
      ) : null}

      {error ? <Alert tone="error">{error}</Alert> : null}
      {note ? <p className="text-sm text-muted" role="status">{note}</p> : null}

      {matches?.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {matches.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={m.full_name} id={m.id} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{m.full_name || "Scriptr user"}</p>
                <p className="truncate text-xs text-muted">Matched by {m.matched_by}</p>
              </div>
              {sent[m.id] ? (
                <span className="text-sm text-ok">{sent[m.id]}</span>
              ) : m.relation === "none" || m.relation === "incoming" ? (
                <Button size="sm" variant="primary" onClick={() => add(m)} disabled={busy}>
                  <UserPlus className="size-4" /> {m.relation === "incoming" ? "Accept" : "Add friend"}
                </Button>
              ) : (
                <span className="text-sm text-muted">{RELATION_LABEL[m.relation]}</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="space-y-2">
        <p className="text-sm font-medium text-ink-2">Or share your invite link</p>
        <CopyLink path={`/community/invite/${friendCode}`} label="Your invite link" shareText="Join me on Scriptr — let's keep each other consistent in the Word." />
        <p className="text-xs text-muted">
          Anyone who opens it can add you straight away. Your code is <span className="font-mono tracking-wider text-ink-2">{friendCode}</span>.
        </p>
      </div>
    </div>
  );
}
