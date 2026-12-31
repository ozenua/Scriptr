import AsyncStorage from "@react-native-async-storage/async-storage";
import { isOnline } from "./net";

/**
 * Last-loaded copies of what the screens show, kept per signed-in user so the app
 * can open with no connection. Loaders wrap their server call in cached(): online
 * it fetches and saves a copy; offline it returns the saved copy straight away.
 */
const PREFIX = "scriptr.cache:";
let user: string | null = null;

/** Set by the auth provider, so one person's saved copies are never shown to another. */
export function setCacheUser(id: string | null) {
  user = id;
}

const key = (k: string) => `${PREFIX}${user}:${k}`;

export async function readCache<T>(k: string): Promise<T | null> {
  if (!user) return null;
  const raw = await AsyncStorage.getItem(key(k)).catch(() => null);
  return raw ? (JSON.parse(raw) as T) : null;
}

export function writeCache(k: string, value: unknown) {
  if (!user) return;
  AsyncStorage.setItem(key(k), JSON.stringify(value)).catch(() => {});
}

export class OfflineError extends Error {
  constructor() {
    super("You're offline, and this hasn't been opened on this phone yet. It will load when you're back online.");
  }
}

export async function cached<T>(k: string, load: () => Promise<T>): Promise<T> {
  if (isOnline()) {
    try {
      const value = await load();
      writeCache(k, value);
      return value;
    } catch (e) {
      if (isOnline()) throw e; // a real error, not a lost connection
    }
  }
  const copy = await readCache<T>(k);
  if (copy !== null) return copy;
  throw new OfflineError();
}

/** Removes everything this phone saved for a user (on sign-out). */
export async function clearUserData(id: string) {
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
  await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(`${PREFIX}${id}:`) || k === `scriptr.outbox:${id}`)).catch(() => {});
}

/** The signed-in user the saved copies belong to (null when signed out). */
export const cacheUser = () => user;
