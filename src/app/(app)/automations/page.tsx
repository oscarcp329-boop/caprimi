import type { Metadata } from "next";
import { AutomationsManager } from "@/components/automations/automations-manager";
import { ConfigNotice, PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { configStatus } from "@/lib/env";
import type { Automation, AutomationRun } from "@/lib/types";

export const metadata: Metadata = { title: "Automatizaciones" };

export default async function AutomationsPage() {
  const { supabase } = await requireUser();
  const [{ data: automations }, { data: runs }, { data: projects }] = await Promise.all([
    supabase.from("automations").select("*").order("created_at", { ascending: false }),
    supabase.from("automation_runs").select("*").order("started_at", { ascending: false }).limit(50),
    supabase.from("projects").select("id, name").order("name"),
  ]);
  const cfg = configStatus();
  return (
    <div>
      <PageHeader title="Automatizaciones" description="Tareas que Capri ejecuta por ti de forma programada: resúmenes, informes, revisiones de correo…" />
      <div className="mx-auto max-w-5xl space-y-3 px-6 pt-6">
        {!cfg.cron && (
          <ConfigNotice title="Ejecución programada desactivada">
            Define <code className="font-mono">CRON_SECRET</code> y despliega en Vercel (vercel.json ya incluye el cron). Mientras tanto puedes usar «Ejecutar ahora».
          </ConfigNotice>
        )}
        {!cfg.serviceRole && (
          <ConfigNotice title="Requiere SUPABASE_SERVICE_ROLE_KEY">Las ejecuciones se registran desde el servidor con el service role.</ConfigNotice>
        )}
        {!(cfg.anthropic || cfg.openai || cfg.gemini) && <ConfigNotice title="Requiere una API de IA">Configura ANTHROPIC_API_KEY, OPENAI_API_KEY o GEMINI_API_KEY.</ConfigNotice>}
      </div>
      <AutomationsManager automations={(automations ?? []) as Automation[]} runs={(runs ?? []) as AutomationRun[]} projects={projects ?? []} />
    </div>
  );
}
