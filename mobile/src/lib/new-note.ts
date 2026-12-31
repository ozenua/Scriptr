import type { NoteType } from "@shared/types";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { ActionSheetIOS, Alert, Platform } from "react-native";
import { createNote } from "./notes";

async function start(type: NoteType) {
  try {
    const { id } = await createNote(type);
    router.push(`/note/${id}`);
  } catch (e) {
    Alert.alert("Couldn't start a note", e instanceof Error ? e.message : "Try again.");
  }
}

/** The coral + button: pick a sermon note or a Bible study. */
export function pickNewNote() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  const options = ["Sermon note", "Bible study", "Cancel"];
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2, title: "New note" }, (i) => {
      if (i === 0) start("sermon");
      if (i === 1) start("study");
    });
  } else {
    Alert.alert("New note", undefined, [
      { text: "Sermon note", onPress: () => start("sermon") },
      { text: "Bible study", onPress: () => start("study") },
      { text: "Cancel", style: "cancel" },
    ]);
  }
}
