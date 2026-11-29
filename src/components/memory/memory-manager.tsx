"use client";
import { Bot, Brain, Pencil, Plus, Search, Trash2, User } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge, EmptyState } from "@/components/ui/misc";
import { clearMemories, createMemory, deleteMemory, updateMemory } from "@/lib/actions/memory";
import type { Memory, MemoryCategory } from "@/lib/types";
import { formatRelative } from "@/lib/utils";

const CATEGORY: Record<MemoryCategory, string> = { preference: "Preferencia", fact: "Dato", context: "Contexto", goal: "Objetivo" };

export function MemoryManager({ memories, projects }: { memories: Memory[]; projects: { id: string; name: string; color: string }[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("preference");
  const [projectId, setProjectId] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const filtered = useMemo(
    () =>
      memories.filter(
        (m) =>
          (filter === "all" || m.category === filter || (filter === "ai" && m.source === "ai")) &&
          m.content.toLowerCase().includes(query.toLowerCase()),
      ),
    [memories, query, filter],
  );

  const add = () =>
    start(async () => {
      setError(null);
      const res = await createMemory({ content, category, project_id: projectId || null });
      if (!res.ok) return setError(res.error);
      setContent("");
    });

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="rounded-xl border border-border bg-elev p-4">
        <Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={2} placeholder="Ej.: Prefiero respuestas concisas con tablas resumen." maxLength={2000} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Select value={category} onChange={(e) => setCategory(e.target.value as MemoryCategory)} className="w-36" aria-label="Categoría">
            {Object.entries(CATEGORY).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-48" aria-label="Ámbito">
            <option value="">Global (todas las conversaciones)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                Sólo en: {p.name}
              </option>
            ))}
          </Select>
          <Button className="ml-auto" onClick={add} disabled={pending || !content.trim()}>
            <Plus size={14} /> Recordar
          </Button>
        </div>
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en la memoria…" className="pl-8" />
        </div>
        <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-40" aria-label="Filtro">
          <option value="all">Todas</option>
          <option value="ai">Guardadas por la IA</option>
          {Object.entries(CATEGORY).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        {memories.length > 0 && (
          <Button
            variant="danger"
            onClick={() => confirm("¿Borrar toda la memoria? Esta acción no se puede deshacer.") && start(async () => void (await clearMemories()))}
          >
            Borrar todo
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<Brain size={18} />} title="Nada por aquí" description="Añade recuerdos o deja que Capri guarde información útil durante las conversaciones." />
      ) : (
        <ul className="space-y-2">
          {filtered.map((m) => {
            const project = projects.find((p) => p.id === m.project_id);
            return (
              <li key={m.id} className="group rounded-xl border border-border bg-elev p-3.5 animate-fade-in">
                {editing === m.id ? (
                  <div>
                    <Textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={3} autoFocus />
                    <div className="mt-2 flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        onClick={() =>
                          start(async () => {
                            const r = await updateMemory(m.id, { content: editText });
                            if (r.ok) setEditing(null);
                            else setError(r.error);
                          })
                        }
                      >
                        Guardar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 text-subtle" title={m.source === "ai" ? "Guardado por la IA" : "Añadido por ti"}>
                      {m.source === "ai" ? <Bot size={15} /> : <User size={15} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-relaxed">{m.content}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge tone="accent">{CATEGORY[m.category]}</Badge>
                        {project ? (
                          <Badge>
                            <span className="h-1.5 w-1.5 rounded-sm" style={{ background: project.color }} /> {project.name}
                          </Badge>
                        ) : (
                          <Badge>Global</Badge>
                        )}
                        <span className="text-[11px] text-subtle">{formatRelative(m.updated_at)}</span>
                      </div>
                    </div>
                    <div className="flex gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                      <button
                        onClick={() => (setEditing(m.id), setEditText(m.content))}
                        className="rounded p-1.5 text-muted hover:bg-hover hover:text-fg"
                        aria-label="Editar"
                      >
                        <Pencil size={13} />
                      </button>
                      <button onClick={() => start(async () => void (await deleteMemory(m.id)))} className="rounded p-1.5 text-muted hover:bg-hover hover:text-danger" aria-label="Eliminar">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
