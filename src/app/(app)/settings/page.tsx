import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />
      <SettingsForm fullName={profile?.full_name ?? ""} email={user.email ?? ""} />
    </div>
  );
}
