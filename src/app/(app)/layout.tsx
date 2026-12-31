import { requireUser } from "@/lib/supabase/server";
import { PrefsProvider, DEFAULT_PREFS } from "@/components/prefs";
import { BottomBar, GlobalShortcuts, Rail } from "@/components/shell/nav";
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
      <div className="min-h-dvh lg:pl-60 xl:pl-70">
        <Rail name={profile?.full_name ?? ""} />
        {/* Gutters 20 / 32 / 48; the bottom padding keeps the last card clear of the pill and FAB. */}
        <main className="px-5 pt-6 pb-[calc(124px+env(safe-area-inset-bottom))] sm:px-8 sm:pt-8 lg:px-12 lg:pt-10 lg:pb-16">
          <div className="content-index">{children}</div>
        </main>
        <BottomBar />
        <GlobalShortcuts />
      </div>
    </PrefsProvider>
  );
}
