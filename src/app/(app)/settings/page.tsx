import Link from "next/link";
import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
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
    <div className="content-reading tracking-[-0.02em]">
      <h1 className="mb-6 text-[28px] leading-tight font-bold">Settings</h1>
      <Link href="/profile" className="mb-3 flex items-center gap-4 rounded-[24px] bg-surface p-4 transition-colors hover:bg-sunken">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-inverse text-lg font-semibold text-on-inverse" aria-hidden>
          {initials(profile?.full_name ?? "")}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-semibold">{profile?.full_name || "Your account"}</span>
          <span className="block truncate text-[13px] text-ink-faint">View and edit your profile</span>
        </span>
        <ChevronRight className="size-5 text-ink-faint" aria-hidden />
      </Link>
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

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "Y") + (parts[1]?.[0] ?? "")).toUpperCase();
}
