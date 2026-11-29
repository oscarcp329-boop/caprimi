import type { Metadata } from "next";
import { MemoryManager } from "@/components/memory/memory-manager";
import { PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import type { Memory } from "@/lib/types";

export const metadata: Metadata = { title: "Memoria" };

export default async function MemoryPage() {
  const { supabase } = await requireUser();
  const [{ data: memories }, { data: projects }] = await Promise.all([
    supabase.from("memories").select("*").order("updated_at", { ascending: false }),
    supabase.from("projects").select("id, name, color").order("name"),
  ]);
  return (
    <div>
      <PageHeader
        title="Memoria"
        description="Lo que Capri recuerda de ti. Se usa como contexto en cada conversación; puedes consultarlo, editarlo o borrarlo cuando quieras."
      />
      <MemoryManager memories={(memories ?? []) as Memory[]} projects={projects ?? []} />
    </div>
  );
}
