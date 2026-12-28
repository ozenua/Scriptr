"use client";

/**
 * On-device copy of recordings until they're safely uploaded (PRD 12.6:
 * "preserve the recording locally where possible"). Audio arrives in
 * one-second chunks, each written to IndexedDB at once, so closing the tab,
 * a crash or a lost connection loses at most a second.
 */

export interface LocalSegment {
  idx: number;
  /** Known once the segment is closed; otherwise estimated from its chunks. */
  durationMs: number | null;
  final: boolean;
  uploaded: boolean;
}

export interface LocalRecording {
  id: string;
  noteId: string;
  userId: string;
  mime: string;
  startedAt: string;
  /** Updated every few seconds while a tab is recording or uploading it. */
  heartbeat: number;
  stopped: boolean;
  segments: LocalSegment[];
}

const DB = "scriptr-audio";
let dbp: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no indexedDB"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore("recordings", { keyPath: "id" });
      const chunks = d.createObjectStore("chunks", { autoIncrement: true });
      chunks.createIndex("segment", ["recordingId", "idx"]);
      chunks.createIndex("recording", "recordingId");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => T | Promise<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const t = d.transaction(stores, mode);
        let out: T;
        Promise.resolve(fn(t)).then((v) => (out = v), reject);
        t.oncomplete = () => resolve(out);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error ?? new Error("aborted"));
      }),
  );
}

const req = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => ((r.onsuccess = () => res(r.result)), (r.onerror = () => rej(r.error))));

export const localStore = {
  available: () => typeof indexedDB !== "undefined",

  put: (rec: LocalRecording) => tx(["recordings"], "readwrite", (t) => void t.objectStore("recordings").put(rec)),

  get: (id: string) => tx(["recordings"], "readonly", (t) => req(t.objectStore("recordings").get(id) as IDBRequest<LocalRecording | undefined>)),

  forNote: (noteId: string) =>
    tx(["recordings"], "readonly", async (t) => {
      const all = (await req(t.objectStore("recordings").getAll())) as LocalRecording[];
      return all.filter((r) => r.noteId === noteId);
    }),

  addChunk: (recordingId: string, idx: number, blob: Blob) =>
    tx(["chunks"], "readwrite", (t) => void t.objectStore("chunks").add({ recordingId, idx, blob })),

  /** The segment's audio, joined from its chunks in order, and how many chunks it has. */
  segment: (recordingId: string, idx: number, mime: string) =>
    tx(["chunks"], "readonly", async (t) => {
      const rows = (await req(t.objectStore("chunks").index("segment").getAll([recordingId, idx]))) as { blob: Blob }[];
      return { blob: new Blob(rows.map((r) => r.blob), { type: mime }), chunks: rows.length };
    }),

  dropSegment: (recordingId: string, idx: number) =>
    tx(["chunks"], "readwrite", async (t) => {
      const store = t.objectStore("chunks");
      const keys = await req(store.index("segment").getAllKeys([recordingId, idx]));
      for (const k of keys) store.delete(k);
    }),

  remove: (recordingId: string) =>
    tx(["recordings", "chunks"], "readwrite", async (t) => {
      t.objectStore("recordings").delete(recordingId);
      const store = t.objectStore("chunks");
      const keys = await req(store.index("recording").getAllKeys(recordingId));
      for (const k of keys) store.delete(k);
    }),
};
