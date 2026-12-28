import { requireUser } from "@/lib/supabase/server";
import { PrefsProvider, DEFAULT_PREFS } from "@/components/prefs";
import { MobileBars, Sidebar } from "@/components/shell/nav";
import type { Preferences } from "@/lib/types";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await requireUser();
  const [{ data: profile }, { data: prefs }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
  ]);
  const merged: Preferences = { ...DEFAULT_PREFS, ...(prefs ?? {}) };

  return (
    <PrefsProvider initial={merged}>
      <div className="flex min-h-dvh">
        <Sidebar name={profile?.full_name ?? ""} />
        <div className="min-w-0 flex-1">
          <MobileBars />
          <main className="mx-auto w-full max-w-5xl px-4 pt-6 pb-28 sm:px-8 md:pt-10 md:pb-16">{children}</main>
        </div>
      </div>
    </PrefsProvider>
  );
}
