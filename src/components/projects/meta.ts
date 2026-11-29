import type { ProjectStatus, TaskPriority, TaskStatus } from "@/lib/types";

export const PRIORITY: Record<TaskPriority, { label: string; tone: "neutral" | "accent" | "warning" | "danger" }> = {
  low: { label: "Baja", tone: "neutral" },
  medium: { label: "Media", tone: "accent" },
  high: { label: "Alta", tone: "warning" },
  urgent: { label: "Urgente", tone: "danger" },
};

export const TASK_STATUS: Record<TaskStatus, string> = {
  todo: "Por hacer",
  in_progress: "En curso",
  done: "Hecha",
};

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; tone: "neutral" | "accent" | "success" | "warning" }> = {
  active: { label: "Activo", tone: "accent" },
  paused: { label: "En pausa", tone: "warning" },
  completed: { label: "Completado", tone: "success" },
  archived: { label: "Archivado", tone: "neutral" },
};

export const PROJECT_COLORS = ["#7c6cff", "#3ecf8e", "#f5a524", "#f2555a", "#38bdf8", "#e879f9", "#a3e635", "#fb923c"];
