import AsyncStorage from "@react-native-async-storage/async-storage";
import { isAuthRetryableFetchError, type Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { clearUserData, setCacheUser } from "./cache";
import { onOnlineChange } from "./net";
import { syncIfPending } from "./offline-notes";
import { supabase } from "./supabase";

/**
 * The last person signed in on this phone. Supabase keeps the session itself, but
 * once the one-hour access token runs out it reports "no session" until it can
 * reach the server to renew it. With this record the app knows whose stored
 * session that is, so it can open offline and renew it when the connection is back.
 */
const LAST_LOGIN = "scriptr.lastLogin";
type LastLogin = { userId: string; email: string | null; at: string };

const Ctx = createContext<{ session: Session | null; loading: boolean; offline: boolean }>({ session: null, loading: true, offline: false });

/** The session Supabase still holds on the phone, used when it can't be renewed offline. */
async function storedSession(): Promise<Session | null> {
  // storageKey is protected in the types but is the documented key Supabase saves the session under.
  const raw = await AsyncStorage.getItem(supabase.auth["storageKey"]).catch(() => null);
  const last = await AsyncStorage.getItem(LAST_LOGIN).catch(() => null);
  if (!raw || !last) return null;
  const s = JSON.parse(raw) as Session;
  const who = JSON.parse(last) as LastLogin;
  return s?.user?.id && s.refresh_token && s.user.id === who.userId ? s : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const signedIn = (s: Session) => {
      setCacheUser(s.user.id);
      setTimeout(() => syncIfPending().catch(() => undefined), 0); // anything written offline goes up now
      setSession(s);
      setOffline(false);
      const last: LastLogin = { userId: s.user.id, email: s.user.email ?? null, at: new Date().toISOString() };
      AsyncStorage.setItem(LAST_LOGIN, JSON.stringify(last)).catch(() => {});
    };

    const load = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (data.session) return signedIn(data.session);
      // No connection to renew the token: carry on as the last user, offline.
      if (error && isAuthRetryableFetchError(error)) {
        const s = await storedSession();
        if (s) {
          setCacheUser(s.user.id);
          setSession(s);
          setOffline(true);
        }
      }
    };
    load().finally(() => setLoading(false));

    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (s) signedIn(s);
      else if (event === "SIGNED_OUT") {
        setSession(null);
        setOffline(false);
        setCacheUser(null);
      }
    });
    // Back online: renew the session (a revoked one signs out as usual).
    const off = onOnlineChange((up) => {
      if (up) load();
    });
    return () => {
      data.subscription.unsubscribe();
      off();
    };
  }, []);

  return <Ctx.Provider value={{ session, loading, offline }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Signs out and forgets this phone's saved copies and unsynced changes for the user. */
export async function signOut() {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id ?? (await storedSession())?.user.id;
  // Online this ends the session everywhere, as before; offline it can only forget it here.
  const { error } = await supabase.auth.signOut();
  if (error) await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  await AsyncStorage.removeItem(LAST_LOGIN).catch(() => {});
  if (id) await clearUserData(id);
}

export function displayName(session: Session | null) {
  const meta = session?.user.user_metadata as { full_name?: string } | undefined;
  return meta?.full_name?.trim() || session?.user.email?.split("@")[0] || "";
}

export function initials(name: string) {
  // First and last name, as on the web ("Ozenua Oluwatobi John" → "OJ").
  const parts = name.split(/\s+/).filter(Boolean);
  const picked = parts.length > 1 ? [parts[0]!, parts[parts.length - 1]!] : parts;
  return picked.map((w) => w[0]!.toUpperCase()).join("") || "S";
}
