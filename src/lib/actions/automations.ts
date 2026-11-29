"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { computeNextRun, safeTz } from "@/lib/automations/schedule";
import { automationSchema, uuid } from "@/lib/validation";
import { fail, type ActionResult } from "./result";

export async function saveAutomation(id: string | null, input: unknown): Promise<ActionResult> {
  const parsed = automationSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error);
  if (id && !uuid.safeParse(id).success) return { ok: false, error: "ID inválido" };
  const { user, supabase } = await requireUser();
  const a = { ...parsed.data, timezone: safeTz(parsed.data.timezone) };
  const row = { ...a, next_run_at: a.enabled ? computeNextRun(a).toISOString() : null };
  const { error } = id
    ? await supabase.from("automations").update(row).eq("id", id)
    : await supabase.from("automations").insert({ ...row, user_id: user.id });
  if (error) return fail(error);
  revalidatePath("/automations");
  return { ok: true };
}

export async function toggleAutomation(id: string, enabled: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "ID inválido" };
  const { supabase } = await requireUser();
  const { data: a } = await supabase.from("automations").select("*").eq("id", id).single();
  if (!a) return { ok: false, error: "No encontrada" };
  const { error } = await supabase
    .from("automations")
    .update({ enabled, next_run_at: enabled ? computeNextRun(a).toISOString() : null })
    .eq("id", id);
  if (error) return fail(error);
  revalidatePath("/automations");
  return { ok: true };
}

export async function deleteAutomation(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "ID inválido" };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("automations").delete().eq("id", id);
  if (error) return fail(error);
  revalidatePath("/automations");
  return { ok: true };
}
