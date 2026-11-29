import { FileText, Lightbulb, ListChecks, NotebookPen, PenLine, Presentation } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { createDocument } from "@/lib/actions/documents";
import { requireUser } from "@/lib/auth";
import type { DocumentRow } from "@/lib/types";
import { formatRelative } from "@/lib/utils";

export const metadata: Metadata = { title: "Workspace" };

const TEMPLATES = [
  { kind: "document", title: "Nuevo documento", label: "Documento", icon: PenLine, desc: "Redacta con ayuda de la IA" },
  { kind: "report", title: "Nuevo informe", label: "Informe", icon: Presentation, desc: "Informes profesionales" },
  { kind: "plan", title: "Plan de trabajo", label: "Plan", icon: ListChecks, desc: "Fases, tareas y plazos" },
  { kind: "summary", title: "Resumen", label: "Resumen", icon: NotebookPen, desc: "Resume documentos y archivos" },
  { kind: "note", title: "Lluvia de ideas", label: "Ideas", icon: Lightbulb, desc: "Genera y organiza ideas" },
];

const KIND_LABEL: Record<string, string> = { note: "Nota", document: "Documento", report: "Informe", plan: "Plan", summary: "Resumen" };

export default async function WorkspacePage() {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("documents")
    .select("id, title, kind, updated_at, content, projects(name, color)")
    .order("updated_at", { ascending: false })
    .limit(100);
  const docs = (data ?? []) as unknown as (Pick<DocumentRow, "id" | "title" | "kind" | "updated_at" | "content"> & { projects: { name: string; color: string } | null })[];

  return (
    <div>
      <PageHeader title="AI Workspace" description="Redacta, analiza y transforma información en documentos listos para usar." />
      <div className="space-y-8 p-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {TEMPLATES.map((t) => (
            <form key={t.label} action={createDocument}>
              <input type="hidden" name="kind" value={t.kind} />
              <input type="hidden" name="title" value={t.title} />
              <button className="group flex h-full w-full flex-col items-start rounded-xl border border-border bg-elev p-4 text-left transition-all hover:-translate-y-0.5 hover:border-border-strong">
                <t.icon size={18} className="text-accent" />
                <span className="mt-3 text-sm font-medium">{t.label}</span>
                <span className="mt-0.5 text-xs text-subtle">{t.desc}</span>
              </button>
            </form>
          ))}
        </div>

        <div>
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-subtle">Documentos</h2>
          {docs.length === 0 ? (
            <EmptyState icon={<FileText size={18} />} title="Aún no hay documentos" description="Elige una plantilla para empezar." />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-elev">
              {docs.map((d) => (
                <li key={d.id}>
                  <Link href={`/workspace/${d.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-hover">
                    <FileText size={15} className="shrink-0 text-subtle" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{d.title}</p>
                      <p className="truncate text-xs text-subtle">{d.content.replace(/[#*_`>|-]/g, "").slice(0, 120) || "Vacío"}</p>
                    </div>
                    {d.projects && (
                      <span className="hidden items-center gap-1.5 text-xs text-muted sm:flex">
                        <span className="h-2 w-2 rounded-sm" style={{ background: d.projects.color }} />
                        {d.projects.name}
                      </span>
                    )}
                    <Badge>{KIND_LABEL[d.kind]}</Badge>
                    <span className="w-20 text-right text-xs text-subtle">{formatRelative(d.updated_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
