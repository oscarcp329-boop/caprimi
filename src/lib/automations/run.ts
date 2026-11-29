import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runAgent } from "@/lib/ai/agent";
import { resolveModel } from "@/lib/ai/catalog";
import { configStatus } from "@/lib/env";
import type { Automation, ProviderId } from "@/lib/types";
import { computeNextRun } from "./schedule";

/**
 * Ejecuta una automatización. `db` debe ser el cliente admin (cron) o el del
 * usuario (ejecución manual); todas las consultas filtran por user_id.
 */
export async function executeAutomation(db: SupabaseClient, automation: Automation) {
  const { data: profile } = await db
    .from("profiles")
    .select("display_name, default_provider, default_model")
    .eq("id", automation.user_id)
    .single();

  const cfg = configStatus();
  let provider = (profile?.default_provider ?? "anthropic") as ProviderId;
  if (!cfg[provider]) provider = (["anthropic", "openai", "gemini"] as const).find((p) => cfg[p]) ?? provider;
  if (!cfg[provider]) throw new Error("No hay ningún proveedor de IA configurado (ANTHROPIC_API_KEY, OPENAI_API_KEY o GEMINI_API_KEY).");
  const model = resolveModel(provider, profile?.default_model);

  const { data: run, error: runErr } = await db
    .from("automation_runs")
    .insert({ automation_id: automation.id, user_id: automation.user_id, status: "running" })
    .select("id")
    .single();
  if (runErr || !run) throw new Error(runErr?.message ?? "No se pudo registrar la ejecución");

  try {
    const result = await runAgent({
      db,
      userId: automation.user_id,
      provider,
      model,
      projectId: automation.project_id,
      conversationId: null,
      automationRunId: run.id,
      displayName: profile?.display_name,
      effort: "medium",
      systemExtra:
        "Estás ejecutando una automatización programada sin el usuario presente. Completa la instrucción de forma autónoma y entrega un resultado final claro y autocontenido. Las acciones externas de escritura quedarán pendientes de aprobación.",
      messages: [{ role: "user", parts: [{ type: "text", text: automation.prompt }] }],
      emit: () => {},
    });

    let documentId: string | null = null;
    if (automation.save_as_document && result.text.trim()) {
      const { data: doc } = await db
        .from("documents")
        .insert({
          user_id: automation.user_id,
          project_id: automation.project_id,
          title: `${automation.name} · ${new Date().toLocaleDateString("es-ES")}`,
          content: result.text,
          kind: "report",
        })
        .select("id")
        .single();
      documentId = doc?.id ?? null;
    }

    await db
      .from("automation_runs")
      .update({ status: "succeeded", output: result.text, document_id: documentId, finished_at: new Date().toISOString() })
      .eq("id", run.id);
    return { runId: run.id, status: "succeeded" as const };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .from("automation_runs")
      .update({ status: "failed", error: message.slice(0, 2000), finished_at: new Date().toISOString() })
      .eq("id", run.id);
    return { runId: run.id, status: "failed" as const, error: message };
  } finally {
    const now = new Date();
    await db
      .from("automations")
      .update({ last_run_at: now.toISOString(), next_run_at: computeNextRun(automation, now).toISOString() })
      .eq("id", automation.id);
  }
}
