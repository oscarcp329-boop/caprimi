import { z } from "zod";

export const uuid = z.string().uuid();
export const providerSchema = z.enum(["anthropic", "openai", "gemini"]);

export const chatRequestSchema = z.object({
  conversationId: uuid.nullish(),
  projectId: uuid.nullish(),
  message: z.string().max(100_000),
  fileIds: z.array(uuid).max(10).default([]),
  provider: providerSchema,
  model: z.string().min(1).max(100),
});

export const registerFileSchema = z.object({
  storagePath: z.string().min(1).max(500),
  name: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(200),
  projectId: uuid.nullish(),
});

export const workspaceGenerateSchema = z.object({
  action: z.enum(["draft", "summarize", "table", "analyze", "plan", "ideas", "report", "improve"]),
  instructions: z.string().max(20_000).default(""),
  currentContent: z.string().max(400_000).default(""),
  sourceDocumentIds: z.array(uuid).max(10).default([]),
  sourceFileIds: z.array(uuid).max(10).default([]),
  projectId: uuid.nullish(),
});

export const actionDecisionSchema = z.object({ decision: z.enum(["approve", "reject"]) });

// Nota: en Zod v4 `.partial()` sigue aplicando `.default()`, por eso los esquemas
// de actualización (patch) se definen aparte, sin valores por defecto.
const projectFields = {
  name: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  description: z.string().max(5000),
  status: z.enum(["active", "paused", "completed", "archived"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
};
export const projectSchema = z.object({
  ...projectFields,
  description: projectFields.description.default(""),
  status: projectFields.status.default("active"),
  color: projectFields.color.default("#7c6cff"),
});
export const projectPatchSchema = z.object(projectFields).partial();

const taskFields = {
  title: z.string().trim().min(1, "El título es obligatorio").max(300),
  description: z.string().max(4000),
  status: z.enum(["todo", "in_progress", "done"]),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  project_id: uuid.nullable(),
};
export const taskSchema = z.object({
  ...taskFields,
  description: taskFields.description.default(""),
  status: taskFields.status.default("todo"),
  priority: taskFields.priority.default("medium"),
  due_date: taskFields.due_date.default(null),
  project_id: taskFields.project_id.default(null),
});
export const taskPatchSchema = z.object(taskFields).partial();

const memoryFields = {
  content: z.string().trim().min(1, "Escribe algo que recordar").max(2000),
  category: z.enum(["preference", "fact", "context", "goal"]),
  project_id: uuid.nullable(),
};
export const memorySchema = z.object({
  ...memoryFields,
  category: memoryFields.category.default("context"),
  project_id: memoryFields.project_id.default(null),
});
export const memoryPatchSchema = z.object(memoryFields).partial();

export const automationSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  prompt: z.string().trim().min(1, "Describe qué debe hacer").max(8000),
  frequency: z.enum(["hourly", "daily", "weekly"]),
  run_hour: z.coerce.number().int().min(0).max(23).default(8),
  run_weekday: z.coerce.number().int().min(0).max(6).default(1),
  timezone: z.string().min(1).max(64).default("UTC"),
  project_id: uuid.nullable().default(null),
  save_as_document: z.boolean().default(true),
  enabled: z.boolean().default(true),
});

export const documentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(400_000),
  kind: z.enum(["note", "document", "report", "plan", "summary"]),
  project_id: uuid.nullable(),
});

export const settingsSchema = z.object({
  display_name: z.string().trim().max(80).nullable(),
  default_provider: providerSchema,
  default_model: z.string().max(100).nullable(),
});

export const DASHBOARD_WIDGETS = ["tasks", "projects", "conversations", "calendar", "automations", "memory", "spotify", "approvals"] as const;
export const widgetsSchema = z.array(z.enum(DASHBOARD_WIDGETS)).max(DASHBOARD_WIDGETS.length);
