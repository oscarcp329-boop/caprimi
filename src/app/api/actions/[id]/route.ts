import { runToolDirect } from "@/lib/ai/tools/executor";
import { getTool } from "@/lib/ai/tools/registry";
import { getUserOrNull } from "@/lib/auth";
import { actionDecisionSchema } from "@/lib/validation";

/** Aprobar o rechazar una acción externa propuesta por la IA. */
export async function POST(request: Request, ctx: RouteContext<"/api/actions/[id]">) {
  const session = await getUserOrNull();
  if (!session) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { user, supabase } = session;
  const { id } = await ctx.params;

  const parsed = actionDecisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Solicitud inválida" }, { status: 400 });

  // Transición atómica pending -> approved/rejected para evitar dobles ejecuciones
  const nextStatus = parsed.data.decision === "approve" ? "approved" : "rejected";
  const { data: action } = await supabase
    .from("pending_actions")
    .update({ status: nextStatus, resolved_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("*")
    .single();
  if (!action) return Response.json({ error: "La acción no existe o ya fue resuelta" }, { status: 409 });
  if (nextStatus === "rejected") return Response.json({ status: "rejected" });

  const tool = getTool(action.tool_name);
  const payload = action.payload as { input: unknown; project_id: string | null };
  const input = tool?.schema.safeParse(payload.input);
  if (!tool || !input?.success) {
    await supabase.from("pending_actions").update({ status: "failed", result: { error: "Acción inválida" } }).eq("id", id);
    return Response.json({ error: "Acción inválida" }, { status: 400 });
  }

  try {
    const result = await runToolDirect(
      tool,
      { userId: user.id, db: supabase, projectId: payload.project_id, conversationId: action.conversation_id, automationRunId: null },
      input.data,
    );
    await supabase.from("pending_actions").update({ status: "executed", result: result ?? null }).eq("id", id);
    if (action.conversation_id) {
      await supabase.from("messages").insert({
        conversation_id: action.conversation_id,
        user_id: user.id,
        role: "assistant",
        content: `✅ Acción aprobada y ejecutada: ${action.summary}`,
      });
    }
    return Response.json({ status: "executed", result });
  } catch (err) {
    const message = (err as Error)?.message ?? "Error";
    await supabase.from("pending_actions").update({ status: "failed", result: { error: message } }).eq("id", id);
    return Response.json({ status: "failed", error: message }, { status: 502 });
  }
}
