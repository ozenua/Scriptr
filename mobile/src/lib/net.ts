import { useEffect, useState } from "react";
import { AppState } from "react-native";

/**
 * Whether the app can reach its servers, learned from real requests: any request
 * that fails to connect marks the app offline, any response marks it online.
 * While offline, a tiny health check runs every 15 seconds and when the app
 * comes back to the foreground, so it notices the connection returning.
 */
let online = true;
const listeners = new Set<(online: boolean) => void>();
let probe: ReturnType<typeof setInterval> | null = null;

export const isOnline = () => online;

export function onOnlineChange(fn: (online: boolean) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function useOnline() {
  const [value, setValue] = useState(online);
  useEffect(() => {
    setValue(online);
    return onOnlineChange(setValue);
  }, []);
  return value;
}

function setOnline(value: boolean) {
  if (value === online) return;
  online = value;
  if (value && probe) {
    clearInterval(probe);
    probe = null;
  }
  if (!value && !probe) probe = setInterval(check, 15_000);
  for (const fn of listeners) fn(value);
}

/** Development only: make every request fail as if there were no connection (Settings switch). */
let simulated = false;
export const simulatingOffline = () => simulated;
export function simulateOffline(on: boolean) {
  if (!__DEV__) return;
  simulated = on;
  if (on) setOnline(false);
  else check();
}

/** fetch that keeps the online flag current. Used by Supabase and the web API client. */
export const netFetch: typeof fetch = async (input, init) => {
  try {
    if (__DEV__ && simulated) throw new TypeError("Network request failed (simulated offline)");
    const res = await fetch(input, init);
    setOnline(true);
    return res;
  } catch (e) {
    if (!(e instanceof Error && e.name === "AbortError")) setOnline(false);
    throw e;
  }
};

const HEALTH = `${(process.env.EXPO_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "")}/auth/v1/health`;

/** Asks the server once whether it's reachable; updates the flag either way. */
export async function check() {
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL) return online;
  try {
    await netFetch(HEALTH, { headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_KEY ?? "" } });
  } catch {
    // netFetch already marked the app offline
  }
  return online;
}

AppState.addEventListener("change", (state) => {
  if (state === "active" && !online) check();
});
