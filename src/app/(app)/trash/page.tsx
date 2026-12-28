import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { EmptyState, PageHeader } from "@/components/ui";
import { TrashList } from "./trash-list";

export const metadata: Metadata = { title: "Trash" };

export default async function TrashPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("notes")
    .select("id, title, note_type, deleted_at")
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false });
  return (
    <div>
      <PageHeader title="Trash" description="Notes stay here for 30 days before they're permanently deleted." />
      {data?.length ? <TrashList notes={data} /> : <EmptyState icon={<Trash2 className="size-5" />} title="Trash is empty" />}
    </div>
  );
}
