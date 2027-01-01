import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import { supabase } from "./supabase";

/**
 * Password reset that comes back to the app. The email link goes to the web page /auth/app, which hands the
 * one-time code to this app (scriptr://reset). PKCE: the code only works with a secret kept on the phone that
 * asked, so a forwarded or intercepted link can't be used elsewhere. A separate client keeps that secret apart
 * from the signed-in session.
 */
const reset = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL || "http://localhost", process.env.EXPO_PUBLIC_SUPABASE_KEY || "missing", {
  auth: { flowType: "pkce", storage: AsyncStorage, storageKey: "scriptr-password-reset", persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
});

export async function sendResetEmail(email: string) {
  const to = Linking.createURL("/reset");
  const web = process.env.EXPO_PUBLIC_API_URL ?? "";
  const { error } = await reset.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${web}/auth/app?to=${encodeURIComponent(to)}` });
  // 429 (asked too often) looks the same as success, like the website: it doesn't reveal whether an account exists.
  if (error && error.status !== 429) throw new Error(error.message);
}

/** Swaps the link's code for a session and signs the app in with it. */
export async function openResetLink(code: string) {
  const { data, error } = await reset.auth.exchangeCodeForSession(code);
  if (error || !data.session) throw new Error("This link has expired or was opened on a different phone. Ask for a new one here.");
  const { access_token, refresh_token } = data.session;
  await reset.auth.signOut({ scope: "local" }).catch(() => {});
  const set = await supabase.auth.setSession({ access_token, refresh_token });
  if (set.error) throw new Error(set.error.message);
}

export async function setNewPassword(next: string, confirm: string) {
  if (next.length < 8) throw new Error("Use at least 8 characters.");
  if (next !== confirm) throw new Error("The passwords don't match.");
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) throw new Error(/different from the old/i.test(error.message) ? "Choose a password you haven't used here before." : error.message);
}

/** Reset codes this phone has already tried, so a replayed link doesn't show the reset screen again. */
const HANDLED = "scriptr:reset-codes-handled";
export async function wasHandled(code: string) {
  const list: string[] = JSON.parse((await AsyncStorage.getItem(HANDLED).catch(() => null)) ?? "[]");
  return list.includes(code);
}
export async function markHandled(code: string) {
  const list: string[] = JSON.parse((await AsyncStorage.getItem(HANDLED).catch(() => null)) ?? "[]");
  await AsyncStorage.setItem(HANDLED, JSON.stringify([...list.filter((c) => c !== code), code].slice(-10))).catch(() => {});
}
