import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentEditor } from "@/components/workspace/document-editor";
import { requireUser } from "@/lib/auth";
import { configStatus } from "@/lib/env";
import type { DocumentRow } from "@/lib/types";

export async function generateMetadata({ params }: PageProps<"/workspace/[id]">): Promise<Metadata> {
  const { supabase } = await requireUser();
  const { id } = await params;
  const { data } = await supabase.from("documents").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Documento" };
}

export default async function DocumentPage({ params }: PageProps<"/workspace/[id]">) {
  const { user, supabase } = await requireUser();
  const { id } = await params;
  const { data: doc } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (!doc) notFound();
  const [{ data: projects }, { data: docs }, { data: files }] = await Promise.all([
    supabase.from("projects").select("id, name, color").order("name"),
    supabase.from("documents").select("id, title").neq("id", id).order("updated_at", { ascending: false }).limit(50),
    supabase.from("files").select("id, name, mime_type").order("created_at", { ascending: false }).limit(50),
  ]);
  const cfg = configStatus();
  return (
    <DocumentEditor
      doc={doc as DocumentRow}
      userId={user.id}
      projects={projects ?? []}
      sourceDocs={docs ?? []}
      sourceFiles={files ?? []}
      aiConfigured={cfg.anthropic || cfg.openai || cfg.gemini}
    />
  );
}
