"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { memoryPatchSchema, memorySchema, uuid } from "@/lib/validation";
import { fail, type ActionResult } from "./result";

export async function createMemory(input: unknown): Promise<ActionResult> {
  const parsed = memorySchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error);
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("memories").insert({ ...parsed.data, user_id: user.id, source: "user" });
  if (error) return fail(error);
  revalidatePath("/memory");
  return { ok: true };
}

export async function updateMemory(id: string, input: unknown): Promise<ActionResult> {
  const parsed = memoryPatchSchema.safeParse(input);
  if (!parsed.success || !uuid.safeParse(id).success) return fail(parsed.error ?? new Error("ID inválido"));
  const { supabase } = await requireUser();
  const { error } = await supabase.from("memories").update(parsed.data).eq("id", id);
  if (error) return fail(error);
  revalidatePath("/memory");
  return { ok: true };
}

export async function deleteMemory(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "ID inválido" };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("memories").delete().eq("id", id);
  if (error) return fail(error);
  revalidatePath("/memory");
  return { ok: true };
}

export async function clearMemories(): Promise<ActionResult> {
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("memories").delete().eq("user_id", user.id);
  if (error) return fail(error);
  revalidatePath("/memory");
  return { ok: true };
}
