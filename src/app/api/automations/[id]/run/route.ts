import { executeAutomation } from "@/lib/automations/run";
import { getUserOrNull } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Automation } from "@/lib/types";

export const maxDuration = 300;

/** Ejecución manual ("Ejecutar ahora") con la sesión del usuario. */
export async function POST(_req: Request, ctx: RouteContext<"/api/automations/[id]/run">) {
  const session = await getUserOrNull();
  if (!session) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await ctx.params;
  const { data } = await session.supabase.from("automations").select("*").eq("id", id).single();
  if (!data) return Response.json({ error: "No encontrada" }, { status: 404 });
  // automation_runs sólo es escribible por el servidor: usamos el cliente admin con filtro por usuario.
  try {
    const result = await executeAutomation(createAdminClient(), data as Automation);
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
