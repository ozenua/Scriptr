import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { SettingsForm } from "./settings-form";
import { ContactSettings } from "@/components/community/contact-settings";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, user } = await requireUser();
  type P = { full_name: string | null; phone: string | null; find_by_email: boolean; find_by_phone: boolean; friend_code: string | null };
  let { data: profile } = await supabase.from("profiles").select("full_name, phone, find_by_email, find_by_phone, friend_code").eq("id", user.id).maybeSingle<P>();
  if (!profile) {
    // Community migration not applied yet: still show the name.
    const { data } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
    profile = data ? { full_name: data.full_name, phone: null, find_by_email: true, find_by_phone: true, friend_code: null } : null;
  }
  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />
      <SettingsForm
        fullName={profile?.full_name ?? ""}
        email={user.email ?? ""}
        contact={
          profile?.friend_code ? (
            <ContactSettings phone={profile.phone} findByEmail={profile.find_by_email} findByPhone={profile.find_by_phone} friendCode={profile.friend_code} />
          ) : null
        }
      />
    </div>
  );
}
