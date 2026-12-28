"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import type { Preferences } from "@/lib/types";
import { deleteRecordingFiles } from "@/lib/audio/storage";

export async function updateProfile(fullName: string) {
  const { supabase, user } = await requireUser();
  const name = fullName.trim().slice(0, 120);
  if (!name) return { error: "Name can't be empty." };
  await supabase.from("profiles").update({ full_name: name }).eq("id", user.id);
  await supabase.auth.updateUser({ data: { full_name: name } });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updatePreferences(patch: Partial<Preferences>) {
  const { supabase, user } = await requireUser();
  const allowed: (keyof Preferences)[] = [
    "default_bible_version", "scripture_display_mode", "scripture_popup", "theme", "editor_preferences", "ai_preferences", "audio_preferences", "timezone",
  ];
  const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k as keyof Preferences)));
  if (typeof clean.timezone === "string") {
    try {
      new Intl.DateTimeFormat("en", { timeZone: clean.timezone });
    } catch {
      return { error: "Unknown timezone." };
    }
  }
  const { error } = await supabase.from("user_preferences").update(clean).eq("user_id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function signOut() {
  const { supabase } = await requireUser();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function deleteAccount(confirmation: string) {
  const { supabase, user } = await requireUser();
  if (confirmation.trim().toLowerCase() !== (user.email ?? "").toLowerCase()) {
    return { error: "Type your email address exactly to confirm." };
  }
  await deleteRecordingFiles(supabase); // stored audio is removed before the account
  const { error } = await supabase.rpc("delete_own_account");
  if (error) return { error: error.message };
  await supabase.auth.signOut();
  redirect("/login?deleted=1");
}
