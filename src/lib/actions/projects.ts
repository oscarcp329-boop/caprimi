"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { projectPatchSchema, projectSchema, taskPatchSchema, taskSchema, uuid } from "@/lib/validation";
import { fail, type ActionResult } from "./result";

export async function createProject(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error);
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase.from("projects").insert({ ...parsed.data, user_id: user.id }).select("id").single();
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true, data: { id: data.id } };
}

export async function updateProject(id: string, input: unknown): Promise<ActionResult> {
  const parsed = projectPatchSchema.safeParse(input);
  if (!parsed.success || !uuid.safeParse(id).success) return fail(parsed.error ?? new Error("ID inválido"));
  const { supabase } = await requireUser();
  const { error } = await supabase.from("projects").update(parsed.data).eq("id", id);
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteProject(id: string) {
  if (!uuid.safeParse(id).success) return;
  const { supabase } = await requireUser();
  await supabase.from("projects").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/projects");
}

export async function createTask(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error);
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase.from("tasks").insert({ ...parsed.data, user_id: user.id }).select("id").single();
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true, data: { id: data.id } };
}

export async function updateTask(id: string, input: unknown): Promise<ActionResult> {
  const parsed = taskPatchSchema.safeParse(input);
  if (!parsed.success || !uuid.safeParse(id).success) return fail(parsed.error ?? new Error("ID inválido"));
  const { supabase } = await requireUser();
  const { error } = await supabase.from("tasks").update(parsed.data).eq("id", id);
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteTask(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "ID inválido" };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("tasks").delete().eq("id", id);
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true };
}
