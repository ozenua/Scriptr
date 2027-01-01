import { docToText } from "@shared/notes/text";
import type { NoteType } from "@shared/types";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { api, ApiError } from "./api";
import { cacheUser } from "./cache";
import { isOnline, onOnlineChange } from "./net";
import type { FullNote, NoteCard, SavePatch } from "./notes";
import { supabase } from "./supabase";

/**
 * Notes written with no connection. Edits, new notes and trashing are kept on the
 * phone in an outbox and sent, in order, as soon as the app is back online.
 *
 * - A note created offline gets a "local-" id and is created on the server, with
 *   everything written so far, when the app reconnects. Its local id keeps working.
 * - Edits to an existing note are merged into one pending save, checked against the
 *   revision the note had when it was opened. If the note changed on another device
 *   in the meantime, nothing is overwritten: the offline version is saved as a
 *   separate copy, "(edited offline)", next to it.
 */
type Edit = { base: number; patch: SavePatch; note_type: NoteType; title: string };
type Outbox = {
  created: Record<string, FullNote>;
  edits: Record<string, Edit>;
  trashed: string[];
  /** local id -> server id, once a note made offline has been created. */
  ids: Record<string, string>;
  /** Latest server revision a sync produced, so an open editor keeps saving cleanly. */
  revisions: Record<string, number>;
};

// Same as notes.ts; kept here so the two modules don't import each other.
const saveNote = (id: string, patch: SavePatch, baseRevision: number, force = false) =>
  api<{ id: string; revision: number; updated_at: string }>(`/api/notes/${id}`, { method: "PATCH", body: { ...patch, baseRevision, ...(force ? { force: true } : {}) } });
const localISO = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

const empty = (): Outbox => ({ created: {}, edits: {}, trashed: [], ids: {}, revisions: {} });
const storeKey = (user: string) => `scriptr.outbox:${user}`;
let box: Outbox = empty();
let boxUser: string | null = null;
const listeners = new Set<() => void>();

async function current(): Promise<Outbox> {
  const user = cacheUser();
  if (user !== boxUser) {
    boxUser = user;
    const raw = user ? await AsyncStorage.getItem(storeKey(user)).catch(() => null) : null;
    box = raw ? { ...empty(), ...(JSON.parse(raw) as Outbox) } : empty();
  }
  return box;
}

function persist() {
  if (boxUser) AsyncStorage.setItem(storeKey(boxUser), JSON.stringify(box)).catch(() => {});
  for (const fn of listeners) fn();
}

export const isLocalId = (id: string) => id.startsWith("local-");

/** Changes waiting to sync. */
export function pendingCount() {
  return Object.keys(box.created).length + Object.keys(box.edits).length + box.trashed.length;
}

export function usePending() {
  const [n, setN] = useState(pendingCount());
  useEffect(() => {
    const update = () => setN(pendingCount());
    listeners.add(update);
    current().then(update);
    return () => void listeners.delete(update);
  }, []);
  return n;
}

/** Runs whenever the outbox changes (saved offline, or sent). */
export function onPendingChange(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** Whether this note still has anything waiting on the phone. */
export function hasPending(id: string) {
  const real = resolve(id);
  return !!box.created[real] || !!box.edits[real] || box.trashed.includes(real);
}

/** Runs after a sync sends anything, so screens can reload with server ids. */
const synced = new Set<() => void>();
export function onSynced(fn: () => void) {
  synced.add(fn);
  return () => void synced.delete(fn);
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

const EMPTY_DOC = { type: "doc", content: [{ type: "paragraph" }] };

/** A new note kept on the phone until it can be created on the server. */
export async function createLocalNote(type: NoteType, series: { id: string; title: string } | null = null): Promise<FullNote> {
  const b = await current();
  const now = new Date().toISOString();
  const note: FullNote = {
    id: `local-${Crypto.randomUUID()}`,
    user_id: cacheUser() ?? "",
    note_type: type,
    title: "",
    content: EMPTY_DOC,
    content_text: "",
    minister_name: null,
    location: null,
    study_topic: null,
    primary_scripture: null,
    note_date: localISO(),
    series_id: series?.id ?? null,
    series_position: null,
    revision: 0,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    series,
  };
  b.created[note.id] = note;
  persist();
  return note;
}

const resolve = (id: string) => box.ids[id] ?? id;

/**
 * Saves an edit: straight to the server when online, otherwise into the outbox.
 * Returns the revision to base the next save on, and whether it was kept offline.
 */
export async function persistNote(id: string, patch: SavePatch, base: number, note: { note_type: NoteType; title: string }, force = false) {
  const b = await current();
  const real = resolve(id);
  if (isLocalId(real)) {
    const n = b.created[real];
    if (n) {
      b.created[real] = { ...n, ...patch, content_text: patch.content ? docToText(patch.content) : n.content_text, updated_at: new Date().toISOString() } as FullNote;
      persist();
    }
    if (isOnline()) sync(); // made offline, now back online: create it on the server
    return { revision: 0, offline: true };
  }
  const rev = Math.max(base, b.revisions[real] ?? 0);
  if (isOnline() && !b.edits[real]) {
    try {
      const saved = await saveNote(real, patch, rev, force);
      b.revisions[real] = saved.revision;
      return { revision: saved.revision, offline: false };
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 0)) throw e; // conflicts and errors go back to the editor
    }
  }
  const prev = b.edits[real];
  b.edits[real] = { base: prev?.base ?? rev, patch: { ...prev?.patch, ...patch }, note_type: note.note_type, title: patch.title ?? prev?.title ?? note.title };
  persist();
  if (isOnline()) sync();
  return { revision: rev, offline: true };
}

/** Moves a note to the trash now, or as soon as the app is back online. */
export async function trashNoteAnywhere(id: string) {
  const b = await current();
  const real = resolve(id);
  if (isLocalId(real)) {
    delete b.created[real];
    persist();
    return;
  }
  if (isOnline()) {
    const { error } = await supabase.from("notes").update({ deleted_at: new Date().toISOString() }).eq("id", real);
    if (!error) {
      delete b.edits[real];
      persist();
      return;
    }
    if (isOnline()) throw new Error(error.message);
  }
  delete b.edits[real];
  if (!b.trashed.includes(real)) b.trashed.push(real);
  persist();
}

// ---------------------------------------------------------------------------
// Reading: what the screens show includes what's waiting to sync
// ---------------------------------------------------------------------------

/** A note made offline (by its local id, or the server id it became). */
export async function localNote(id: string): Promise<FullNote | null> {
  const b = await current();
  return b.created[resolve(id)] ?? null;
}

/** The server id a local note became, once synced. */
export async function serverId(id: string) {
  await current();
  return resolve(id);
}

/** A server note with offline edits applied; null if it was trashed offline. */
export async function overlayNote(n: FullNote | null): Promise<FullNote | null> {
  const b = await current();
  if (!n) return null;
  if (b.trashed.includes(n.id)) return null;
  const e = b.edits[n.id];
  if (!e) return n;
  return { ...n, ...e.patch, revision: Math.max(n.revision, b.revisions[n.id] ?? 0) } as FullNote;
}

function card(n: FullNote): NoteCard {
  return {
    id: n.id,
    title: n.title,
    note_type: n.note_type,
    note_date: n.note_date,
    minister_name: n.minister_name,
    primary_scripture: n.primary_scripture,
    updated_at: n.updated_at,
    snippet: n.content_text.replace(/\s+/g, " ").trim().slice(0, 160),
    series: n.series,
    scriptureCount: 0,
    study_topic: n.study_topic,
    summary: false,
  };
}

/** Note cards with offline changes applied: new notes first, edits shown, trashed ones hidden. */
export async function overlayCards(cards: NoteCard[], opts: { type?: NoteType; seriesId?: string } = {}): Promise<NoteCard[]> {
  const b = await current();
  const fresh = Object.values(b.created)
    .filter((n) => (!opts.type || n.note_type === opts.type) && (!opts.seriesId || n.series_id === opts.seriesId))
    .map(card);
  const out = cards
    .filter((c) => !b.trashed.includes(c.id))
    .map((c) => {
      const p = b.edits[c.id]?.patch;
      if (!p) return c;
      return {
        ...c,
        ...(p.title !== undefined ? { title: p.title } : {}),
        ...(p.note_date ? { note_date: p.note_date } : {}),
        ...(p.minister_name !== undefined ? { minister_name: p.minister_name } : {}),
        ...(p.primary_scripture !== undefined ? { primary_scripture: p.primary_scripture } : {}),
        ...(p.study_topic !== undefined ? { study_topic: p.study_topic } : {}),
        ...(p.content ? { snippet: docToText(p.content).replace(/\s+/g, " ").trim().slice(0, 160) } : {}),
      };
    });
  return [...fresh, ...out];
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

let running: Promise<void> | null = null;

/** Sends everything waiting, oldest kind first; stops quietly if the connection drops again. */
export function sync(): Promise<void> {
  if (!running) running = run().finally(() => (running = null));
  return running;
}

/** True when the failure was the connection, so the rest waits for the next sync. */
const lostConnection = (e: unknown) => (e instanceof ApiError && e.status === 0) || !isOnline();

async function createOnServer(n: Pick<FullNote, "note_type" | "title" | "content" | "minister_name" | "location" | "study_topic" | "note_date">) {
  const { id } = await api<{ id: string }>("/api/notes", {
    method: "POST",
    body: { note_type: n.note_type, title: n.title, content: n.content, minister_name: n.minister_name, location: n.location, study_topic: n.study_topic, note_date: n.note_date },
  });
  return id;
}

async function run() {
  const b = await current();
  if (!isOnline() || !boxUser || !pendingCount()) return;
  let { data } = await supabase.auth.getSession();
  // After a while offline the sign-in has expired; renew it before sending anything.
  if (!data.session) data = (await supabase.auth.refreshSession().catch(() => ({ data: { session: null } }))).data as typeof data;
  if (!data.session) return; // tried again on the next sync tick
  let sent = false;
  try {
    for (const [localId, n] of Object.entries(b.created)) {
      const id = await createOnServer(n);
      if (n.series_id) {
        const { data: last } = await supabase.from("notes").select("series_position").eq("series_id", n.series_id).order("series_position", { ascending: false, nullsFirst: false }).limit(1);
        await supabase.from("notes").update({ series_id: n.series_id, series_position: (last?.[0]?.series_position ?? 0) + 1 }).eq("id", id);
      }
      let revision = 1;
      if (n.primary_scripture) revision = (await saveNote(id, { primary_scripture: n.primary_scripture }, 1, true)).revision;
      b.ids[localId] = id;
      b.revisions[id] = revision;
      // Typed into while it was being created: send what was added as a normal edit.
      const latest = b.created[localId];
      if (latest && latest !== n) {
        const { title, content, minister_name, location, study_topic, primary_scripture, note_date } = latest;
        b.edits[id] = { base: revision, patch: { title, content, minister_name, location, study_topic, primary_scripture, note_date } as SavePatch, note_type: latest.note_type, title };
      }
      delete b.created[localId];
      persist();
      sent = true;
    }

    for (const [id, e] of Object.entries(b.edits)) {
      try {
        const saved = await saveNote(id, e.patch, e.base);
        b.revisions[id] = saved.revision;
      } catch (err) {
        if (lostConnection(err)) throw err;
        if (!(err instanceof ApiError) || (err.status !== 409 && err.status !== 404)) throw err;
        // Changed (or deleted) elsewhere: keep both by saving the offline version as its own note.
        const server = (err.body as { note?: FullNote } | undefined)?.note;
        await createOnServer({
          note_type: e.note_type,
          title: `${(e.patch.title ?? server?.title ?? e.title) || "Untitled"} (edited offline)`,
          content: e.patch.content ?? server?.content ?? EMPTY_DOC,
          minister_name: e.patch.minister_name ?? server?.minister_name ?? null,
          location: e.patch.location ?? server?.location ?? null,
          study_topic: e.patch.study_topic ?? server?.study_topic ?? null,
          note_date: e.patch.note_date ?? server?.note_date ?? localISO(),
        });
      }
      delete b.edits[id];
      persist();
      sent = true;
    }

    for (const id of [...b.trashed]) {
      const { error } = await supabase.from("notes").update({ deleted_at: new Date().toISOString() }).eq("id", id);
      if (error) throw new Error(error.message);
      b.trashed = b.trashed.filter((x) => x !== id);
      persist();
      sent = true;
    }
  } catch (e) {
    // Left in the outbox; the next sync (reconnect, foreground, next save, or the timer) tries again.
    if (e instanceof ApiError && e.status === 401) await supabase.auth.refreshSession().catch(() => undefined);
    if (__DEV__) console.warn("[sync] will retry:", e instanceof Error ? e.message : e);
  } finally {
    if (sent) for (const fn of synced) fn();
  }
}

/** Syncs if anything is waiting and the app is online and signed in. Cheap when there's nothing. */
export async function syncIfPending() {
  if (!isOnline() || !cacheUser()) return;
  await current();
  if (pendingCount()) await sync();
}

// Sync is never left waiting for one moment: it runs when the connection returns, when the
// app opens or comes back to the foreground, right after sign-in, and every 20 seconds while
// anything is still waiting (so a failed attempt, like an expired sign-in, is retried).
onOnlineChange((up) => {
  if (up) syncIfPending();
});
AppState.addEventListener("change", (state) => {
  if (state === "active") syncIfPending();
});
setInterval(() => {
  if (pendingCount()) syncIfPending();
}, 20_000);
