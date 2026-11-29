"use client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { createProject, updateProject } from "@/lib/actions/projects";
import type { Project } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PROJECT_COLORS, PROJECT_STATUS } from "./meta";

export function ProjectFormButton({ project, variant = "primary" }: { project?: Project; variant?: "primary" | "outline" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [color, setColor] = useState(project?.color ?? PROJECT_COLORS[0]);
  const [pending, start] = useTransition();

  function submit(fd: FormData) {
    setError(null);
    const input = {
      name: fd.get("name"),
      description: fd.get("description") ?? "",
      status: fd.get("status") ?? "active",
      color,
    };
    start(async () => {
      const res = project ? await updateProject(project.id, input) : await createProject(input);
      if (!res.ok) return setError(res.error);
      setOpen(false);
      if (!project && res.data && "id" in res.data) router.push(`/projects/${res.data.id}`);
      else router.refresh();
    });
  }

  return (
    <>
      <Button variant={variant} size={project ? "sm" : "md"} onClick={() => setOpen(true)}>
        {project ? "Editar" : (
          <>
            <Plus size={15} /> Nuevo proyecto
          </>
        )}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={project ? "Editar proyecto" : "Nuevo proyecto"}>
        <form action={submit} className="space-y-4">
          <div>
            <Label htmlFor="name">Nombre</Label>
            <Input id="name" name="name" defaultValue={project?.name} required maxLength={120} autoFocus placeholder="Lanzamiento web" />
          </div>
          <div>
            <Label htmlFor="description">Descripción y contexto</Label>
            <Textarea
              id="description"
              name="description"
              rows={4}
              defaultValue={project?.description}
              placeholder="Objetivos, alcance, público… La IA usará este contexto en las conversaciones del proyecto."
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="status">Estado</Label>
              <Select id="status" name="status" defaultValue={project?.status ?? "active"}>
                {Object.entries(PROJECT_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Color</Label>
              <div className="flex h-9 items-center gap-1.5">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={cn("h-5 w-5 rounded-md transition-transform", color === c && "scale-110 ring-2 ring-fg/60 ring-offset-2 ring-offset-[var(--bg-elev)]")}
                    style={{ background: c }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            </div>
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {project ? "Guardar" : "Crear proyecto"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
