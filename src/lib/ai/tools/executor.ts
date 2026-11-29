import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { IntegrationProvider } from "@/lib/types";
import { getActiveIntegration, IntegrationError } from "@/lib/integrations/tokens";
import { configStatus } from "@/lib/env";
import type { AgentEvent, ToolCallResult, ToolSpec } from "../providers/types";
import { ALL_TOOLS, getTool, type ToolContext, type ToolDefinition } from "./registry";

interface ConnectedIntegration {
  provider: IntegrationProvider;
  scopes: string[];
}

/** Herramientas disponibles: internas + las de integraciones conectadas con los scopes concedidos. */
export async function availableTools(db: SupabaseClient, userId: string): Promise<ToolDefinition[]> {
  const cfg = configStatus();
  let connected: ConnectedIntegration[] = [];
  if (cfg.serviceRole && cfg.encryption) {
    const { data } = await db.from("integrations").select("provider, scopes").eq("user_id", userId);
    connected = (data ?? []) as ConnectedIntegration[];
  }
  return ALL_TOOLS.filter((t) => {
    if (!t.integration) return true;
    const integ = connected.find((c) => c.provider === t.integration);
    if (!integ) return false;
    return (t.requiredScopes ?? []).every((s) => integ.scopes.includes(s));
  });
}

export function toSpecs(tools: ToolDefinition[]): ToolSpec[] {
  return tools.map((t) => ({ name: t.name, description: t.description, schema: t.schema }));
}

function serialize(v: unknown) {
  const s = JSON.stringify(v ?? null);
  return s.length > 60_000 ? s.slice(0, 60_000) + "…(truncado)" : s;
}

/** Ejecuta una acción ya validada (usado tras la aprobación del usuario). */
export async function runToolDirect(tool: ToolDefinition, ctx: ToolContext, input: unknown) {
  if (tool.integration) {
    const integ = await getActiveIntegration(ctx.userId, tool.integration);
    ctx = { ...ctx, accessToken: integ.accessToken };
  }
  return tool.execute(ctx, input);
}

/**
 * Crea el ejecutor de herramientas para un turno del agente.
 * - Valida la entrada con Zod (la entrada en streaming puede llegar truncada).
 * - Las acciones externas de escritura crean una `pending_action` salvo auto-aprobación.
 */
export function createToolExecutor(opts: {
  ctx: ToolContext;
  allowed: ToolDefinition[];
  emit: (e: AgentEvent) => void;
  onEvent?: (e: Extract<AgentEvent, { type: "tool_end" }>) => void;
}) {
  return async (name: string, rawInput: unknown): Promise<ToolCallResult> => {
    const tool = opts.allowed.find((t) => t.name === name) ?? undefined;
    if (!tool || !getTool(name)) return { content: `Herramienta desconocida o no disponible: ${name}`, isError: true };

    const finish = (status: "ok" | "error" | "pending_approval", summary?: string, actionId?: string) => {
      const ev = { type: "tool_end" as const, name, label: tool.label, status, summary, actionId };
      opts.emit(ev);
      opts.onEvent?.(ev);
    };

    opts.emit({ type: "tool_start", name, label: tool.label });
    const parsed = tool.schema.safeParse(rawInput);
    if (!parsed.success) {
      finish("error", "Parámetros inválidos");
      return { content: `Parámetros inválidos: ${parsed.error.message}`, isError: true };
    }

    try {
      if (tool.integration) {
        const integ = await getActiveIntegration(opts.ctx.userId, tool.integration);
        if (tool.kind === "write" && !integ.autoApprove) {
          const summary = tool.summarize?.(parsed.data) ?? tool.label;
          const { data, error } = await opts.ctx.db
            .from("pending_actions")
            .insert({
              user_id: opts.ctx.userId,
              conversation_id: opts.ctx.conversationId,
              automation_run_id: opts.ctx.automationRunId,
              tool_name: name,
              summary,
              payload: { input: parsed.data, project_id: opts.ctx.projectId },
            })
            .select("id")
            .single();
          if (error) throw error;
          finish("pending_approval", summary, data.id);
          return {
            content:
              "La acción NO se ha ejecutado todavía: requiere la aprobación del usuario y se ha creado una solicitud que verá en pantalla. Informa al usuario de que debe aprobarla; no afirmes que se ha completado.",
          };
        }
        const result = await tool.execute({ ...opts.ctx, accessToken: integ.accessToken }, parsed.data);
        finish("ok", tool.summarize?.(parsed.data));
        return { content: serialize(result) };
      }
      const result = await tool.execute(opts.ctx, parsed.data);
      finish("ok");
      return { content: serialize(result) };
    } catch (err) {
      const msg = err instanceof IntegrationError || err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err);
      finish("error", msg.slice(0, 200));
      return { content: `Error al ejecutar ${name}: ${msg}`, isError: true };
    }
  };
}
