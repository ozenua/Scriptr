"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useTheme } from "next-themes";
import type { Preferences } from "@/lib/types";

const Ctx = createContext<{ prefs: Preferences; setPrefs: (p: Partial<Preferences>) => void } | null>(null);

export function PrefsProvider({ initial, children }: { initial: Preferences; children: React.ReactNode }) {
  const [prefs, set] = useState(initial);
  const { setTheme } = useTheme();
  useEffect(() => set(initial), [initial]);
  useEffect(() => setTheme(prefs.theme), [prefs.theme, setTheme]);
  return <Ctx.Provider value={{ prefs, setPrefs: (p) => set((x) => ({ ...x, ...p })) }}>{children}</Ctx.Provider>;
}

export function usePrefs() {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePrefs outside PrefsProvider");
  return v;
}

export const DEFAULT_PREFS: Preferences = {
  default_bible_version: null,
  scripture_display_mode: "hidden",
  scripture_popup: "popover",
  theme: "system",
  editor_preferences: { fontSize: "md", lineSpacing: "relaxed", defaultNoteType: "sermon" },
  ai_preferences: { autoTopics: true, autoSummaries: false },
  audio_preferences: { playbackRate: 1 },
  progress_preferences: { weeklyGoal: 3, weekStart: 1, seenBadges: [] },
  timezone: "UTC",
};
