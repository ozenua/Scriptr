import type { NoteType } from "@shared/types";
import { router } from "expo-router";
import { Alert } from "react-native";
import { ApiError } from "./api";
import { createNote } from "./notes";
import { createLocalNote } from "./offline-notes";
import { setNoteSeries } from "./sermon";

/** Creates a note and opens it; optionally inside a series, or already recording. */
export async function startNote(type: NoteType, opts: { seriesId?: string; record?: boolean } = {}) {
  try {
    let id: string;
    try {
      id = (await createNote(type)).id;
      if (opts.seriesId) await setNoteSeries(id, opts.seriesId).catch(() => undefined);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 0)) throw e;
      // Offline: write it on the phone; it's created on the server when the app reconnects.
      id = (await createLocalNote(type, opts.seriesId ? { id: opts.seriesId, title: "" } : null)).id;
    }
    router.push({ pathname: "/note/[id]", params: { id, ...(opts.record ? { record: "1" } : {}) } });
  } catch (e) {
    Alert.alert("Couldn't start a note", e instanceof Error ? e.message : "Try again.");
  }
}
