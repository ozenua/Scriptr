import type { NoteType } from "@shared/types";
import { router } from "expo-router";
import { Alert } from "react-native";
import { createNote } from "./notes";
import { setNoteSeries } from "./sermon";

/** Creates a note and opens it; optionally inside a series, or already recording. */
export async function startNote(type: NoteType, opts: { seriesId?: string; record?: boolean } = {}) {
  try {
    const { id } = await createNote(type);
    if (opts.seriesId) await setNoteSeries(id, opts.seriesId).catch(() => undefined);
    router.push({ pathname: "/note/[id]", params: { id, ...(opts.record ? { record: "1" } : {}) } });
  } catch (e) {
    Alert.alert("Couldn't start a note", e instanceof Error ? e.message : "Try again.");
  }
}
