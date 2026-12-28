import Link from "next/link";
import type { Metadata } from "next";
import { Tags } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { EmptyState, PageHeader } from "@/components/ui";
import { formatDate, plural } from "@/lib/format";
import { NewTopicForm } from "./new-topic";

export const metadata: Metadata = { title: "Topics" };

export default async function TopicsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { new: suggested } = await searchParams;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("topic_stats").select("*").order("note_count", { ascending: false }).order("name");
  const topics = data ?? [];

  return (
    <div>
      <PageHeader title="Topics" description="Subjects that run through your sermons and studies." />
      <NewTopicForm initial={suggested ?? ""} />
      {topics.length ? (
        <ul className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {topics.map((t) => (
            <li key={t.id}>
              <Link href={`/topics/${t.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3 hover:border-line-strong">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{t.name}</span>
                  <span className="block text-xs text-muted">
                    {plural(t.note_count, "note")}{t.last_used ? ` · last ${formatDate(t.last_used)}` : ""}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6">
          <EmptyState icon={<Tags className="size-5" />} title="No topics yet">
            Add topics like Faith or Prayer from any note, or create one above. Topics can be shared across many notes.
          </EmptyState>
        </div>
      )}
    </div>
  );
}
