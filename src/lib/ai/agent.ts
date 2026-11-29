import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProviderId, ToolEvent } from "@/lib/types";
import { buildSystemPrompt } from "./context";
import { getProvider, type AgentEvent, type HistoryMessage } from "./providers";
import { availableTools, createToolExecutor, toSpecs } from "./tools/executor";

export interface RunAgentOptions {
  db: SupabaseClient;
  userId: string;
  provider: ProviderId;
  model: string;
  projectId: string | null;
  conversationId: string | null;
  automationRunId?: string | null;
  messages: HistoryMessage[];
  displayName?: string | null;
  systemExtra?: string;
  effort?: "low" | "medium" | "high";
  /** Desactiva herramientas (p. ej. generación pura en el Workspace). */
  noTools?: boolean;
  signal?: AbortSignal;
  emit: (e: AgentEvent) => void;
}

/** Punto de entrada único para ejecutar un turno del asistente (chat, workspace, automatizaciones). */
export async function runAgent(opts: RunAgentOptions) {
  const tools = opts.noTools ? [] : await availableTools(opts.db, opts.userId);
  const system = await buildSystemPrompt({
    db: opts.db,
    userId: opts.userId,
    projectId: opts.projectId,
    tools,
    displayName: opts.displayName,
    extra: opts.systemExtra,
  });
  const toolEvents: ToolEvent[] = [];
  const executeTool = createToolExecutor({
    ctx: {
      userId: opts.userId,
      db: opts.db,
      projectId: opts.projectId,
      conversationId: opts.conversationId,
      automationRunId: opts.automationRunId ?? null,
    },
    allowed: tools,
    emit: opts.emit,
    onEvent: (e) => toolEvents.push({ name: e.name, label: e.label, status: e.status, summary: e.summary, actionId: e.actionId }),
  });
  const result = await getProvider(opts.provider).run({
    model: opts.model,
    system,
    messages: opts.messages,
    tools: toSpecs(tools),
    effort: opts.effort,
    signal: opts.signal,
    emit: opts.emit,
    executeTool,
  });
  return { ...result, toolEvents };
}
