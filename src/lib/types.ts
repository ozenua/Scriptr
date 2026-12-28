export type NoteType = "sermon" | "study";
export type DisplayMode = "hidden" | "compact" | "full";

export interface Note {
  id: string;
  user_id: string;
  note_type: NoteType;
  title: string;
  content: TiptapDoc;
  content_text: string;
  minister_name: string | null;
  location: string | null;
  study_topic: string | null;
  primary_scripture: string | null;
  note_date: string;
  series_id: string | null;
  series_position: number | null;
  revision: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TiptapDoc {
  type: string;
  content?: TiptapDoc[];
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

export interface Series {
  id: string;
  title: string;
  description: string | null;
  cover_image: string | null;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
  last_accessed_at: string | null;
}

export interface Topic {
  id: string;
  name: string;
  description: string | null;
}

export interface NoteScripture {
  id: string;
  source_type: "auto" | "manual" | "removed";
  source_position: number | null;
  scripture_reference_id: string;
  ref_key: string;
}

export interface Preferences {
  default_bible_version: string | null;
  scripture_display_mode: DisplayMode;
  scripture_popup: "popover" | "panel";
  theme: "light" | "dark" | "system";
  editor_preferences: { fontSize?: "sm" | "md" | "lg"; lineSpacing?: "normal" | "relaxed" | "loose"; defaultNoteType?: NoteType };
  ai_preferences: { autoTopics?: boolean; autoSummaries?: boolean };
  audio_preferences: { playbackRate?: number };
  progress_preferences: { weeklyGoal?: number; weekStart?: 0 | 1; seenBadges?: string[] };
  timezone: string;
}

export const NOTE_TYPE_LABEL: Record<NoteType, string> = { sermon: "Sermon", study: "Bible study" };

export function noteTitle(n: { title: string; note_type: NoteType }) {
  return n.title.trim() || (n.note_type === "sermon" ? "Untitled sermon" : "Untitled study");
}
