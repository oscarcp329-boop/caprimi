import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { IntegrationProvider } from "@/lib/types";
import { GOOGLE_SCOPES, SPOTIFY_SCOPES } from "@/lib/integrations/config";
import * as google from "@/lib/integrations/google";
import * as spotify from "@/lib/integrations/spotify";

export interface ToolContext {
  userId: string;
  db: SupabaseClient;
  projectId: string | null;
  conversationId: string | null;
  automationRunId: string | null;
  /** Access token resuelto para integraciones (lo inyecta el ejecutor). */
  accessToken?: string;
}

export interface ToolDefinition<S extends z.ZodType = z.ZodType> {
  name: string;
  label: string;
  description: string;
  schema: S;
  /** "write" + integración => requiere aprobación del usuario salvo auto-aprobación. */
  kind: "read" | "write";
  integration?: IntegrationProvider;
  requiredScopes?: string[];
  summarize?: (input: z.infer<S>) => string;
  execute: (ctx: ToolContext, input: z.infer<S>) => Promise<unknown>;
}

function defineTool<S extends z.ZodType>(t: ToolDefinition<S>): ToolDefinition {
  return t as unknown as ToolDefinition;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato AAAA-MM-DD");

// ---------------------------------------------------------------------------
// Herramientas internas (actúan sobre los datos de Capri del propio usuario)
// ---------------------------------------------------------------------------
const internalTools = [
  defineTool({
    name: "list_projects",
    label: "Consultar proyectos",
    description: "Lista los proyectos del usuario con su estado y número de tareas abiertas.",
    schema: z.object({}),
    kind: "read",
    async execute(ctx) {
      const { data, error } = await ctx.db
        .from("projects")
        .select("id, name, description, status, tasks(status)")
        .eq("user_id", ctx.userId)
        .order("updated_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        description: p.description,
        open_tasks: (p.tasks as { status: string }[]).filter((t) => t.status !== "done").length,
      }));
    },
  }),
  defineTool({
    name: "list_tasks",
    label: "Consultar tareas",
    description: "Lista tareas del usuario. Filtra por proyecto o estado si se indica. Útil para resúmenes de progreso.",
    schema: z.object({
      project_id: z.string().uuid().optional().describe("ID del proyecto; si se omite se usa el proyecto actual o todas"),
      status: z.enum(["todo", "in_progress", "done"]).optional(),
      limit: z.number().int().min(1).max(100).optional(),
    }),
    kind: "read",
    async execute(ctx, input) {
      let q = ctx.db
        .from("tasks")
        .select("id, title, status, priority, due_date, project_id")
        .eq("user_id", ctx.userId)
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(input.limit ?? 50);
      const pid = input.project_id ?? ctx.projectId;
      if (pid) q = q.eq("project_id", pid);
      if (input.status) q = q.eq("status", input.status);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  }),
  defineTool({
    name: "create_task",
    label: "Crear tarea",
    description: "Crea una tarea. Si hay un proyecto activo y no se indica otro, se asigna a ese proyecto.",
    schema: z.object({
      title: z.string().min(1).max(300),
      description: z.string().max(4000).optional(),
      priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
      due_date: isoDate.optional().describe("Fecha de entrega AAAA-MM-DD"),
      project_id: z.string().uuid().optional(),
    }),
    kind: "write",
    async execute(ctx, input) {
      const { data, error } = await ctx.db
        .from("tasks")
        .insert({
          user_id: ctx.userId,
          project_id: input.project_id ?? ctx.projectId,
          title: input.title,
          description: input.description ?? "",
          priority: input.priority ?? "medium",
          due_date: input.due_date ?? null,
        })
        .select("id, title, priority, due_date")
        .single();
      if (error) throw error;
      return data;
    },
  }),
  defineTool({
    name: "update_task",
    label: "Actualizar tarea",
    description: "Actualiza el estado, prioridad, título o fecha de una tarea existente.",
    schema: z.object({
      task_id: z.string().uuid(),
      title: z.string().min(1).max(300).optional(),
      status: z.enum(["todo", "in_progress", "done"]).optional(),
      priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
      due_date: isoDate.nullable().optional(),
    }),
    kind: "write",
    async execute(ctx, { task_id, ...patch }) {
      const { data, error } = await ctx.db
        .from("tasks")
        .update(patch)
        .eq("id", task_id)
        .eq("user_id", ctx.userId)
        .select("id, title, status, priority, due_date")
        .single();
      if (error) throw error;
      return data;
    },
  }),
  defineTool({
    name: "save_memory",
    label: "Guardar en memoria",
    description:
      "Guarda información duradera y útil sobre el usuario (preferencias, objetivos, hechos relevantes). Úsalo sólo cuando el usuario comparta algo que convenga recordar en futuras conversaciones. El usuario puede revisarlo y borrarlo.",
    schema: z.object({
      content: z.string().min(1).max(2000),
      category: z.enum(["preference", "fact", "context", "goal"]),
      scope: z.enum(["global", "project"]).describe("'project' la asocia sólo al proyecto actual"),
    }),
    kind: "write",
    async execute(ctx, input) {
      const { data, error } = await ctx.db
        .from("memories")
        .insert({
          user_id: ctx.userId,
          content: input.content,
          category: input.category,
          project_id: input.scope === "project" ? ctx.projectId : null,
          source: "ai",
        })
        .select("id")
        .single();
      if (error) throw error;
      return { saved: true, id: data.id };
    },
  }),
  defineTool({
    name: "create_document",
    label: "Crear documento",
    description:
      "Crea un documento en el Workspace (Markdown). Úsalo para informes, planes de trabajo, resúmenes o borradores largos que el usuario quiera conservar.",
    schema: z.object({
      title: z.string().min(1).max(200),
      content: z.string().min(1).describe("Contenido en Markdown"),
      kind: z.enum(["note", "document", "report", "plan", "summary"]),
    }),
    kind: "write",
    async execute(ctx, input) {
      const { data, error } = await ctx.db
        .from("documents")
        .insert({ user_id: ctx.userId, project_id: ctx.projectId, title: input.title, content: input.content, kind: input.kind })
        .select("id, title")
        .single();
      if (error) throw error;
      return { id: data.id, title: data.title, url: `/workspace/${data.id}` };
    },
  }),
  defineTool({
    name: "read_file",
    label: "Leer archivo",
    description: "Lee el texto extraído de un archivo subido por el usuario (PDF, DOCX, TXT) a partir de su ID.",
    schema: z.object({ file_id: z.string().uuid() }),
    kind: "read",
    async execute(ctx, { file_id }) {
      const { data, error } = await ctx.db
        .from("files")
        .select("name, mime_type, extracted_text")
        .eq("id", file_id)
        .eq("user_id", ctx.userId)
        .single();
      if (error) throw error;
      return { name: data.name, text: (data.extracted_text ?? "(sin texto extraíble)").slice(0, 100_000) };
    },
  }),
  defineTool({
    name: "read_document",
    label: "Leer documento",
    description: "Lee el contenido de un documento del Workspace a partir de su ID.",
    schema: z.object({ document_id: z.string().uuid() }),
    kind: "read",
    async execute(ctx, { document_id }) {
      const { data, error } = await ctx.db
        .from("documents")
        .select("title, kind, content, updated_at")
        .eq("id", document_id)
        .eq("user_id", ctx.userId)
        .single();
      if (error) throw error;
      return data;
    },
  }),
];

// ---------------------------------------------------------------------------
// Integraciones externas
// ---------------------------------------------------------------------------
const integrationTools = [
  defineTool({
    name: "calendar_list_events",
    label: "Google Calendar · ver eventos",
    description: "Lista los próximos eventos del calendario principal de Google del usuario.",
    schema: z.object({
      time_min: z.string().optional().describe("Inicio ISO 8601 (por defecto ahora)"),
      time_max: z.string().optional().describe("Fin ISO 8601"),
      max_results: z.number().int().min(1).max(50).optional(),
    }),
    kind: "read",
    integration: "google",
    requiredScopes: [GOOGLE_SCOPES.calendar],
    execute: (ctx, i) =>
      google.listCalendarEvents(ctx.accessToken!, { timeMin: i.time_min, timeMax: i.time_max, maxResults: i.max_results }),
  }),
  defineTool({
    name: "calendar_create_event",
    label: "Google Calendar · crear evento",
    description:
      "Crea un evento en Google Calendar. Requiere aprobación del usuario. Usa fechas ISO 8601 con zona horaria (o AAAA-MM-DD para todo el día).",
    schema: z.object({
      summary: z.string().min(1).max(300),
      start: z.string(),
      end: z.string(),
      description: z.string().max(4000).optional(),
      location: z.string().max(300).optional(),
      attendees: z.array(z.string().email()).max(20).optional(),
      time_zone: z.string().optional().describe("Zona IANA, p. ej. Europe/Madrid"),
    }),
    kind: "write",
    integration: "google",
    requiredScopes: [GOOGLE_SCOPES.calendar],
    summarize: (i) => `Crear evento «${i.summary}» de ${i.start} a ${i.end}${i.attendees?.length ? ` con ${i.attendees.join(", ")}` : ""}`,
    execute: (ctx, i) =>
      google.createCalendarEvent(ctx.accessToken!, {
        summary: i.summary,
        start: i.start,
        end: i.end,
        description: i.description,
        location: i.location,
        attendees: i.attendees,
        timeZone: i.time_zone,
      }),
  }),
  defineTool({
    name: "gmail_search",
    label: "Gmail · buscar correos",
    description: "Busca correos en Gmail usando la sintaxis de búsqueda de Gmail (p. ej. 'is:unread newer_than:2d').",
    schema: z.object({ query: z.string().min(1).max(500), max_results: z.number().int().min(1).max(20).optional() }),
    kind: "read",
    integration: "google",
    requiredScopes: [GOOGLE_SCOPES.gmailRead],
    execute: (ctx, i) => google.searchEmails(ctx.accessToken!, i.query, i.max_results),
  }),
  defineTool({
    name: "gmail_send",
    label: "Gmail · enviar correo",
    description: "Envía un correo desde la cuenta de Gmail del usuario. Requiere aprobación explícita del usuario.",
    schema: z.object({
      to: z.string().min(3).max(500),
      subject: z.string().min(1).max(300),
      body: z.string().min(1).max(20000),
      cc: z.string().max(500).optional(),
    }),
    kind: "write",
    integration: "google",
    requiredScopes: [GOOGLE_SCOPES.gmailSend],
    summarize: (i) => `Enviar correo a ${i.to} con asunto «${i.subject}»`,
    execute: (ctx, i) => google.sendEmail(ctx.accessToken!, i),
  }),
  defineTool({
    name: "drive_search",
    label: "Google Drive · buscar",
    description: "Busca archivos en Google Drive por nombre o contenido.",
    schema: z.object({ query: z.string().min(1).max(200), max_results: z.number().int().min(1).max(25).optional() }),
    kind: "read",
    integration: "google",
    requiredScopes: [GOOGLE_SCOPES.drive],
    execute: (ctx, i) => google.searchDrive(ctx.accessToken!, i.query, i.max_results),
  }),
  defineTool({
    name: "drive_read_file",
    label: "Google Drive · leer archivo",
    description: "Lee el contenido de texto de un archivo de Google Drive (Docs, Sheets como CSV, Slides o texto plano).",
    schema: z.object({ file_id: z.string().min(1).max(200) }),
    kind: "read",
    integration: "google",
    requiredScopes: [GOOGLE_SCOPES.drive],
    execute: (ctx, i) => google.readDriveFile(ctx.accessToken!, i.file_id),
  }),
  defineTool({
    name: "spotify_now_playing",
    label: "Spotify · reproduciendo",
    description: "Muestra qué está sonando ahora en Spotify.",
    schema: z.object({}),
    kind: "read",
    integration: "spotify",
    requiredScopes: [SPOTIFY_SCOPES.readPlayback],
    execute: (ctx) => spotify.nowPlaying(ctx.accessToken!),
  }),
  defineTool({
    name: "spotify_search",
    label: "Spotify · buscar canciones",
    description: "Busca canciones en Spotify.",
    schema: z.object({ query: z.string().min(1).max(200), limit: z.number().int().min(1).max(10).optional() }),
    kind: "read",
    integration: "spotify",
    requiredScopes: [],
    execute: (ctx, i) => spotify.searchTracks(ctx.accessToken!, i.query, i.limit),
  }),
  defineTool({
    name: "spotify_control",
    label: "Spotify · controlar reproducción",
    description: "Reproduce, pausa o salta canciones en el dispositivo activo de Spotify (requiere Premium). Requiere aprobación.",
    schema: z.object({
      action: z.enum(["play", "pause", "next", "previous"]),
      track_uri: z.string().startsWith("spotify:track:").optional(),
    }),
    kind: "write",
    integration: "spotify",
    requiredScopes: [SPOTIFY_SCOPES.modifyPlayback],
    summarize: (i) => `Spotify: ${{ play: "reproducir", pause: "pausar", next: "siguiente", previous: "anterior" }[i.action]}${i.track_uri ? ` ${i.track_uri}` : ""}`,
    execute: (ctx, i) => spotify.controlPlayback(ctx.accessToken!, i.action, i.track_uri),
  }),
];

export const ALL_TOOLS: ToolDefinition[] = [...internalTools, ...integrationTools];

export function getTool(name: string) {
  return ALL_TOOLS.find((t) => t.name === name);
}
