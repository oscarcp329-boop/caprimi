"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { disconnectIntegration } from "@/lib/integrations/tokens";
import { isIntegrationProvider } from "@/lib/integrations/config";
import { settingsSchema, uuid, widgetsSchema } from "@/lib/validation";
import { fail, type ActionResult } from "./result";

export async function saveSettings(input: unknown): Promise<ActionResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error);
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveDashboardWidgets(widgets: unknown): Promise<ActionResult> {
  const parsed = widgetsSchema.safeParse(widgets);
  if (!parsed.success) return fail(parsed.error);
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("profiles").update({ dashboard_widgets: parsed.data }).eq("id", user.id);
  if (error) return fail(error);
  revalidatePath("/");
  return { ok: true };
}

export async function disconnect(provider: string): Promise<ActionResult> {
  if (!isIntegrationProvider(provider)) return { ok: false, error: "Proveedor desconocido" };
  const { user } = await requireUser();
  try {
    await disconnectIntegration(user.id, provider);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/integrations");
  return { ok: true };
}

export async function setAutoApprove(integrationId: string, autoApprove: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(integrationId).success) return { ok: false, error: "ID inválido" };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("integrations").update({ auto_approve: autoApprove }).eq("id", integrationId);
  if (error) return fail(error);
  revalidatePath("/integrations");
  return { ok: true };
}

export async function deleteConversation(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "ID inválido" };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("conversations").delete().eq("id", id);
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function renameConversation(id: string, title: string): Promise<ActionResult> {
  const t = title.trim().slice(0, 120);
  if (!uuid.safeParse(id).success || !t) return { ok: false, error: "Datos inválidos" };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("conversations").update({ title: t }).eq("id", id);
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true };
}
