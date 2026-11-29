"use client";
import { CalendarDays, Circle, CircleCheck, CircleDot, Plus, Trash2 } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { Badge } from "@/components/ui/misc";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createTask, deleteTask, updateTask } from "@/lib/actions/projects";
import type { Task, TaskPriority, TaskStatus } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { PRIORITY, TASK_STATUS } from "./meta";

const COLUMNS: TaskStatus[] = ["todo", "in_progress", "done"];
const ICON = { todo: Circle, in_progress: CircleDot, done: CircleCheck };
const NEXT: Record<TaskStatus, TaskStatus> = { todo: "in_progress", in_progress: "done", done: "todo" };

type Patch = { id: string; patch: Partial<Task> } | { id: string; remove: true };

export function TaskBoard({ tasks, projectId }: { tasks: Task[]; projectId: string }) {
  const [optimistic, apply] = useOptimistic(tasks, (state: Task[], p: Patch) =>
    "remove" in p ? state.filter((t) => t.id !== p.id) : state.map((t) => (t.id === p.id ? { ...t, ...p.patch } : t)),
  );
  const [, start] = useTransition();
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [due, setDue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [adding, startAdd] = useTransition();
  const today = new Date().toLocaleDateString("sv-SE"); // AAAA-MM-DD local

  const patch = (id: string, p: Partial<Task>) =>
    start(async () => {
      apply({ id, patch: p });
      await updateTask(id, p);
    });

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError(null);
    startAdd(async () => {
      const res = await createTask({ title, priority, due_date: due || null, project_id: projectId });
      if (!res.ok) return setError(res.error);
      setTitle("");
      setDue("");
    });
  }

  return (
    <div>
      <form onSubmit={add} className="mb-5 flex flex-col gap-2 sm:flex-row">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nueva tarea…" maxLength={300} className="flex-1" />
        <div className="flex gap-2">
          <Select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)} className="w-28" aria-label="Prioridad">
            {Object.entries(PRIORITY).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="w-40" aria-label="Fecha de entrega" />
          <Button type="submit" disabled={adding || !title.trim()}>
            <Plus size={15} /> Añadir
          </Button>
        </div>
      </form>
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = optimistic.filter((t) => t.status === col);
          const Icon = ICON[col];
          return (
            <div key={col} className="rounded-xl border border-border bg-panel/50">
              <div className="flex h-10 items-center gap-2 border-b border-border px-3 text-[13px] font-medium">
                <Icon size={14} className={cn(col === "done" ? "text-success" : col === "in_progress" ? "text-warning" : "text-subtle")} />
                {TASK_STATUS[col]}
                <span className="text-xs text-subtle">{list.length}</span>
              </div>
              <ul className="space-y-1.5 p-2">
                {list.length === 0 && <li className="px-2 py-3 text-center text-xs text-subtle">Vacío</li>}
                {list.map((t) => (
                  <li key={t.id} className="group rounded-lg border border-border bg-elev p-2.5 transition-colors hover:border-border-strong">
                    <div className="flex items-start gap-2">
                      <button
                        onClick={() => patch(t.id, { status: NEXT[t.status] })}
                        className="mt-0.5 text-subtle hover:text-accent"
                        title={`Mover a «${TASK_STATUS[NEXT[t.status]]}»`}
                        aria-label="Cambiar estado"
                      >
                        <Icon size={15} />
                      </button>
                      <p className={cn("flex-1 text-sm leading-snug", t.status === "done" && "text-subtle line-through")}>{t.title}</p>
                      <button
                        onClick={() =>
                          start(async () => {
                            apply({ id: t.id, remove: true });
                            await deleteTask(t.id);
                          })
                        }
                        className="text-subtle opacity-0 transition-opacity hover:text-danger group-hover:opacity-100 focus:opacity-100"
                        aria-label="Eliminar tarea"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-2 pl-6">
                      <select
                        value={t.priority}
                        onChange={(e) => patch(t.id, { priority: e.target.value as TaskPriority })}
                        className="cursor-pointer appearance-none bg-transparent text-[11px] focus:outline-none"
                        aria-label="Prioridad"
                      >
                        {Object.entries(PRIORITY).map(([k, v]) => (
                          <option key={k} value={k} className="bg-elev">
                            {v.label}
                          </option>
                        ))}
                      </select>
                      <Badge tone={PRIORITY[t.priority].tone}>{PRIORITY[t.priority].label}</Badge>
                      <label className={cn("ml-auto flex cursor-pointer items-center gap-1 text-[11px]", t.due_date && t.due_date < today && t.status !== "done" ? "text-danger" : "text-subtle")}>
                        <CalendarDays size={11} />
                        {t.due_date ? formatDate(t.due_date) : "Sin fecha"}
                        <input
                          type="date"
                          value={t.due_date ?? ""}
                          onChange={(e) => patch(t.id, { due_date: e.target.value || null })}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
