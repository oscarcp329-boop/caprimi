import { FileText, MessageSquarePlus, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileList } from "@/components/projects/file-list";
import { PROJECT_STATUS } from "@/components/projects/meta";
import { ProjectFormButton } from "@/components/projects/project-form";
import { Tabs } from "@/components/projects/tabs";
import { TaskBoard } from "@/components/projects/task-board";
import { Badge, EmptyState } from "@/components/ui/misc";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Button } from "@/components/ui/button";
import { deleteProject } from "@/lib/actions/projects";
import { createDocument } from "@/lib/actions/documents";
import { requireUser } from "@/lib/auth";
import type { Conversation, DocumentRow, FileRow, Project, Task } from "@/lib/types";
import { formatRelative } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/projects/[id]">): Promise<Metadata> {
  const { supabase } = await requireUser();
  const { id } = await params;
  const { data } = await supabase.from("projects").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Proyecto" };
}

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const { user, supabase } = await requireUser();
  const { id } = await params;
  const { data: p } = await supabase.from("projects").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const project = p as Project;

  const [{ data: tasks }, { data: docs }, { data: files }, { data: convs }] = await Promise.all([
    supabase.from("tasks").select("*").eq("project_id", id).order("due_date", { ascending: true, nullsFirst: false }).order("created_at"),
    supabase.from("documents").select("id, title, kind, updated_at").eq("project_id", id).order("updated_at", { ascending: false }),
    supabase.from("files").select("id, name, mime_type, size_bytes, created_at").eq("project_id", id).order("created_at", { ascending: false }),
    supabase.from("conversations").select("id, title, updated_at").eq("project_id", id).order("updated_at", { ascending: false }),
  ]);
  const taskList = (tasks ?? []) as Task[];
  const done = taskList.filter((t) => t.status === "done").length;
  const today = new Date().toISOString().slice(0, 10);
  const overdue = taskList.filter((t) => t.status !== "done" && t.due_date && t.due_date < today).length;
  const inProgress = taskList.filter((t) => t.status === "in_progress").length;
  const pct = taskList.length ? Math.round((done / taskList.length) * 100) : 0;
  const deleteAction = deleteProject.bind(null, id);

  return (
    <div>
      <div className="border-b border-border px-6 py-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="h-3 w-3 rounded" style={{ background: project.color }} />
              <h1 className="truncate text-lg font-semibold tracking-tight">{project.name}</h1>
              <Badge tone={PROJECT_STATUS[project.status].tone}>{PROJECT_STATUS[project.status].label}</Badge>
            </div>
            {project.description && <p className="mt-1.5 max-w-2xl whitespace-pre-line text-sm text-muted">{project.description}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={`/chat?project=${id}`}
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-accent px-2.5 text-xs font-medium text-white hover:bg-accent-hover"
            >
              <MessageSquarePlus size={13} /> Chat del proyecto
            </Link>
            <ProjectFormButton project={project} variant="outline" />
            <form action={deleteAction}>
              <ConfirmSubmit
                message="¿Eliminar el proyecto con todas sus tareas y conversaciones?"
                label="Eliminar proyecto"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-danger"
              >
                <Trash2 size={14} />
              </ConfirmSubmit>
            </form>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Progreso" value={`${pct}%`} />
          <Stat label="En curso" value={inProgress} />
          <Stat label="Completadas" value={`${done}/${taskList.length}`} />
          <Stat label="Vencidas" value={overdue} danger={overdue > 0} />
        </div>
      </div>

      <Tabs
        tabs={[
          { id: "tasks", label: "Tareas", count: taskList.length, content: <TaskBoard tasks={taskList} projectId={id} /> },
          {
            id: "docs",
            label: "Notas y documentos",
            count: docs?.length ?? 0,
            content: (
              <div>
                <form action={createDocument} className="mb-3 flex justify-end gap-2">
                  <input type="hidden" name="project_id" value={id} />
                  <input type="hidden" name="kind" value="note" />
                  <input type="hidden" name="title" value="Nueva nota" />
                  <Button type="submit" variant="outline" size="sm">
                    <FileText size={13} /> Nueva nota
                  </Button>
                </form>
                {(docs ?? []).length === 0 ? (
                  <EmptyState icon={<FileText size={18} />} title="Sin documentos" description="Crea notas o pide a la IA que genere informes para este proyecto." />
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border bg-elev">
                    {(docs as Pick<DocumentRow, "id" | "title" | "kind" | "updated_at">[]).map((d) => (
                      <li key={d.id}>
                        <Link href={`/workspace/${d.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-hover">
                          <FileText size={14} className="text-subtle" />
                          <span className="flex-1 truncate text-sm">{d.title}</span>
                          <Badge>{d.kind}</Badge>
                          <span className="text-xs text-subtle">{formatRelative(d.updated_at)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ),
          },
          {
            id: "files",
            label: "Archivos",
            count: files?.length ?? 0,
            content: <FileList files={(files ?? []) as FileRow[]} userId={user.id} projectId={id} />,
          },
          {
            id: "chats",
            label: "Conversaciones",
            count: convs?.length ?? 0,
            content:
              (convs ?? []).length === 0 ? (
                <EmptyState
                  icon={<MessageSquarePlus size={18} />}
                  title="Sin conversaciones"
                  description="Las conversaciones del proyecto comparten su contexto: tareas, documentos y memoria."
                />
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border bg-elev">
                  {(convs as Pick<Conversation, "id" | "title" | "updated_at">[]).map((c) => (
                    <li key={c.id}>
                      <Link href={`/chat/${c.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-hover">
                        <span className="flex-1 truncate text-sm">{c.title}</span>
                        <span className="text-xs text-subtle">{formatRelative(c.updated_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ),
          },
        ]}
      />
    </div>
  );
}

function Stat({ label, value, danger }: { label: string; value: string | number; danger?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-panel/60 px-3 py-2">
      <p className="text-[11px] text-subtle">{label}</p>
      <p className={`text-lg font-semibold tracking-tight ${danger ? "text-danger" : ""}`}>{value}</p>
    </div>
  );
}
