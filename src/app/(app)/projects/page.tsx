import { FolderKanban } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PROJECT_STATUS } from "@/components/projects/meta";
import { ProjectFormButton } from "@/components/projects/project-form";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import type { Project } from "@/lib/types";
import { formatRelative } from "@/lib/utils";

export const metadata: Metadata = { title: "Proyectos" };

export default async function ProjectsPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("projects").select("*, tasks(status, due_date)").order("updated_at", { ascending: false });
  const projects = (data ?? []) as (Project & { tasks: { status: string; due_date: string | null }[] })[];
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader title="Proyectos" description="Organiza tareas, documentos y conversaciones con contexto propio." actions={<ProjectFormButton />} />
      <div className="p-6">
        {projects.length === 0 ? (
          <EmptyState
            icon={<FolderKanban size={18} />}
            title="Crea tu primer proyecto"
            description="Cada proyecto mantiene su propio contexto: la IA conocerá sus tareas, documentos y archivos."
            action={<ProjectFormButton />}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => {
              const total = p.tasks.length;
              const done = p.tasks.filter((t) => t.status === "done").length;
              const overdue = p.tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < today).length;
              const pct = total ? Math.round((done / total) * 100) : 0;
              return (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className="group flex flex-col rounded-xl border border-border bg-elev p-4 transition-all hover:-translate-y-0.5 hover:border-border-strong animate-slide-up"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded" style={{ background: p.color }} />
                    <h3 className="flex-1 truncate text-sm font-medium">{p.name}</h3>
                    <Badge tone={PROJECT_STATUS[p.status].tone}>{PROJECT_STATUS[p.status].label}</Badge>
                  </div>
                  <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-sm text-muted">{p.description || "Sin descripción"}</p>
                  <div className="mt-4 h-1 overflow-hidden rounded-full bg-hover">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: p.color }} />
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-xs text-subtle">
                    <span>
                      {done}/{total} tareas
                    </span>
                    {overdue > 0 && <span className="text-danger">{overdue} vencidas</span>}
                    <span className="ml-auto">{formatRelative(p.updated_at)}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
