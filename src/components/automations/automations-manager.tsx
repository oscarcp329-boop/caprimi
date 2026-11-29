"use client";
import { ChevronDown, Clock, FileText, Pencil, Play, Plus, Trash2, Workflow } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Markdown } from "@/components/ui/markdown";
import { LocalTime } from "@/components/local-time";
import { Badge, EmptyState, Spinner } from "@/components/ui/misc";
import { deleteAutomation, saveAutomation, toggleAutomation } from "@/lib/actions/automations";
import { FREQUENCY_LABEL, WEEKDAYS } from "@/lib/automations/schedule";
import type { Automation, AutomationRun, Frequency } from "@/lib/types";
import { cn, formatRelative } from "@/lib/utils";

const PRESETS = [
  { name: "Resumen diario de tareas", prompt: "Revisa mis tareas pendientes de todos los proyectos y prepara un resumen priorizado de lo que debo hacer hoy, destacando lo vencido.", frequency: "daily" as Frequency },
  { name: "Informe semanal de proyectos", prompt: "Prepara un informe semanal del estado de cada proyecto activo: progreso, tareas completadas, bloqueos y próximos pasos.", frequency: "weekly" as Frequency },
  { name: "Revisión de correo", prompt: "Busca en Gmail los correos no leídos de las últimas 24 horas y resume los importantes, indicando cuáles requieren respuesta.", frequency: "daily" as Frequency },
];

export function AutomationsManager({ automations, runs, projects }: { automations: Automation[]; runs: AutomationRun[]; projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Automation | Partial<Automation> | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [, start] = useTransition();

  async function runNow(id: string) {
    setRunning(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/automations/${id}/run`, { method: "POST" });
      const json = await res.json();
      setMessage(res.ok ? (json.status === "succeeded" ? "Ejecución completada." : `Falló: ${json.error}`) : json.error);
      setExpanded(id);
      router.refresh();
    } finally {
      setRunning(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setEditing({ frequency: "daily", run_hour: 8, run_weekday: 1, save_as_document: true, enabled: true })}>
          <Plus size={14} /> Nueva automatización
        </Button>
        {PRESETS.map((p) => (
          <Button key={p.name} variant="outline" size="sm" onClick={() => setEditing({ ...p, run_hour: 8, run_weekday: 1, save_as_document: true, enabled: true })}>
            {p.name}
          </Button>
        ))}
      </div>
      {message && <p className="text-sm text-muted">{message}</p>}

      {automations.length === 0 ? (
        <EmptyState icon={<Workflow size={18} />} title="Sin automatizaciones" description="Programa instrucciones para que Capri las ejecute automáticamente con tus datos e integraciones." />
      ) : (
        <ul className="space-y-2">
          {automations.map((a) => {
            const myRuns = runs.filter((r) => r.automation_id === a.id);
            const last = myRuns[0];
            return (
              <li key={a.id} className="rounded-xl border border-border bg-elev">
                <div className="flex flex-wrap items-center gap-3 p-4">
                  <button
                    role="switch"
                    aria-checked={a.enabled}
                    aria-label="Activar automatización"
                    onClick={() => start(async () => void (await toggleAutomation(a.id, !a.enabled)))}
                    className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", a.enabled ? "bg-accent" : "bg-active")}
                  >
                    <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", a.enabled ? "left-[18px]" : "left-0.5")} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{a.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-subtle">
                      <Clock size={11} />
                      {FREQUENCY_LABEL[a.frequency]}
                      {a.frequency !== "hourly" && ` · ${String(a.run_hour).padStart(2, "0")}:00`}
                      {a.frequency === "weekly" && ` · ${WEEKDAYS[a.run_weekday]}`} · {a.timezone}
                      {a.enabled && a.next_run_at && (
                        <span>
                          · próxima <LocalTime value={a.next_run_at} options={{ dateStyle: "short", timeStyle: "short" }} />
                        </span>
                      )}
                    </p>
                  </div>
                  {last && <Badge tone={last.status === "succeeded" ? "success" : last.status === "failed" ? "danger" : "warning"}>{last.status === "succeeded" ? "OK" : last.status === "failed" ? "Error" : "En curso"}</Badge>}
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="secondary" onClick={() => runNow(a.id)} disabled={running === a.id}>
                      {running === a.id ? <Spinner className="h-3 w-3" /> : <Play size={12} />} Ejecutar ahora
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => setEditing(a)} aria-label="Editar">
                      <Pencil size={13} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => confirm("¿Eliminar esta automatización?") && start(async () => void (await deleteAutomation(a.id)))}
                      aria-label="Eliminar"
                    >
                      <Trash2 size={13} />
                    </Button>
                    {myRuns.length > 0 && (
                      <Button size="icon" variant="ghost" onClick={() => setExpanded(expanded === a.id ? null : a.id)} aria-label="Historial">
                        <ChevronDown size={14} className={cn("transition-transform", expanded === a.id && "rotate-180")} />
                      </Button>
                    )}
                  </div>
                </div>
                {expanded === a.id && (
                  <div className="space-y-3 border-t border-border p-4">
                    {myRuns.slice(0, 5).map((r) => (
                      <div key={r.id} className="rounded-lg border border-border bg-panel p-3">
                        <div className="flex items-center gap-2 text-xs text-subtle">
                          <Badge tone={r.status === "succeeded" ? "success" : r.status === "failed" ? "danger" : "warning"}>{r.status}</Badge>
                          {formatRelative(r.started_at)}
                          {r.document_id && (
                            <Link href={`/workspace/${r.document_id}`} className="ml-auto flex items-center gap-1 text-accent">
                              <FileText size={11} /> Ver documento
                            </Link>
                          )}
                        </div>
                        {r.error && <p className="mt-2 text-sm text-danger">{r.error}</p>}
                        {r.output && (
                          <div className="mt-2 max-h-64 overflow-y-auto">
                            <Markdown className="text-sm">{r.output}</Markdown>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editing && <AutomationDialog initial={editing} projects={projects} onClose={() => setEditing(null)} />}
    </div>
  );
}

function AutomationDialog({ initial, projects, onClose }: { initial: Partial<Automation>; projects: { id: string; name: string }[]; onClose: () => void }) {
  const [frequency, setFrequency] = useState<Frequency>(initial.frequency ?? "daily");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const tz = initial.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  function submit(fd: FormData) {
    start(async () => {
      const res = await saveAutomation(initial.id ?? null, {
        name: fd.get("name"),
        prompt: fd.get("prompt"),
        frequency,
        run_hour: fd.get("run_hour") ?? 8,
        run_weekday: fd.get("run_weekday") ?? 1,
        timezone: tz,
        project_id: fd.get("project_id") || null,
        save_as_document: fd.get("save_as_document") === "on",
        enabled: initial.enabled ?? true,
      });
      if (!res.ok) return setError(res.error);
      onClose();
    });
  }

  return (
    <Dialog open onClose={onClose} title={initial.id ? "Editar automatización" : "Nueva automatización"}>
      <form action={submit} className="space-y-4">
        <div>
          <Label htmlFor="a-name">Nombre</Label>
          <Input id="a-name" name="name" defaultValue={initial.name} required maxLength={120} />
        </div>
        <div>
          <Label htmlFor="a-prompt">Instrucción para la IA</Label>
          <Textarea id="a-prompt" name="prompt" defaultValue={initial.prompt} rows={5} required maxLength={8000} />
          <p className="mt-1 text-[11px] text-subtle">Puede usar tus tareas, proyectos, memoria e integraciones conectadas. Las acciones externas quedarán pendientes de tu aprobación.</p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label>Frecuencia</Label>
            <Select value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
              {Object.entries(FREQUENCY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
          {frequency !== "hourly" && (
            <div>
              <Label>Hora</Label>
              <Select name="run_hour" defaultValue={initial.run_hour ?? 8}>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, "0")}:00
                  </option>
                ))}
              </Select>
            </div>
          )}
          {frequency === "weekly" && (
            <div>
              <Label>Día</Label>
              <Select name="run_weekday" defaultValue={initial.run_weekday ?? 1}>
                {WEEKDAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
        <div>
          <Label>Proyecto (contexto)</Label>
          <Select name="project_id" defaultValue={initial.project_id ?? ""}>
            <option value="">Ninguno</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="save_as_document" defaultChecked={initial.save_as_document ?? true} className="accent-[var(--accent)]" />
          Guardar cada resultado como documento en el Workspace
        </label>
        <p className="text-[11px] text-subtle">Zona horaria: {tz}</p>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pending}>
            Guardar
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
