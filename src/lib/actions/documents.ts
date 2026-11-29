"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { documentSchema, uuid } from "@/lib/validation";
import { fail, type ActionResult } from "./result";

export async function createDocument(formData: FormData) {
  const { user, supabase } = await requireUser();
  const projectId = formData.get("project_id");
  const kind = String(formData.get("kind") ?? "document");
  const parsed = documentSchema.safeParse({
    title: String(formData.get("title") || "Sin título"),
    content: "",
    kind,
    project_id: projectId && uuid.safeParse(projectId).success ? projectId : null,
  });
  if (!parsed.success) throw new Error("Datos inválidos");
  const { data, error } = await supabase.from("documents").insert({ ...parsed.data, user_id: user.id }).select("id").single();
  if (error) throw error;
  revalidatePath("/workspace");
  redirect(`/workspace/${data.id}`);
}

export async function saveDocument(id: string, input: unknown): Promise<ActionResult> {
  const parsed = documentSchema.partial().safeParse(input);
  if (!parsed.success || !uuid.safeParse(id).success) return fail(parsed.error ?? new Error("ID inválido"));
  const { supabase } = await requireUser();
  const { error } = await supabase.from("documents").update(parsed.data).eq("id", id);
  if (error) return fail(error);
  revalidatePath("/workspace");
  return { ok: true };
}

export async function deleteDocument(id: string) {
  if (!uuid.safeParse(id).success) return;
  const { supabase } = await requireUser();
  await supabase.from("documents").delete().eq("id", id);
  revalidatePath("/workspace");
  redirect("/workspace");
}
