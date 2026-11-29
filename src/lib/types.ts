// Tipos de filas de la base de datos (ver supabase/migrations/0001_init.sql)

export type ProjectStatus = "active" | "paused" | "completed" | "archived";
export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type DocumentKind = "note" | "document" | "report" | "plan" | "summary";
export type MemoryCategory = "preference" | "fact" | "context" | "goal";
export type ProviderId = "anthropic" | "openai" | "gemini";
export type IntegrationProvider = "google" | "spotify";
export type Frequency = "hourly" | "daily" | "weekly";

export interface Profile {
  id: string;
  display_name: string | null;
  default_provider: ProviderId;
  default_model: string | null;
  dashboard_widgets: string[];
}

export interface Project {
  id: string;
  user_id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  color: string;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  project_id: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentRow {
  id: string;
  user_id: string;
  project_id: string | null;
  title: string;
  content: string;
  kind: DocumentKind;
  created_at: string;
  updated_at: string;
}

export interface FileRow {
  id: string;
  user_id: string;
  project_id: string | null;
  name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  extracted_text: string | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  project_id: string | null;
  title: string;
  provider: ProviderId;
  model: string;
  created_at: string;
  updated_at: string;
}

export interface AttachmentRef {
  id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
}

export interface ToolEvent {
  name: string;
  label: string;
  status: "ok" | "error" | "pending_approval";
  summary?: string;
  actionId?: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  attachments: AttachmentRef[];
  tool_events: ToolEvent[];
  created_at: string;
}

export interface Memory {
  id: string;
  user_id: string;
  project_id: string | null;
  category: MemoryCategory;
  content: string;
  source: "user" | "ai";
  created_at: string;
  updated_at: string;
}

export interface Integration {
  id: string;
  user_id: string;
  provider: IntegrationProvider;
  account_label: string | null;
  scopes: string[];
  auto_approve: boolean;
  created_at: string;
}

export interface PendingAction {
  id: string;
  user_id: string;
  conversation_id: string | null;
  automation_run_id: string | null;
  tool_name: string;
  summary: string;
  payload: Record<string, unknown>;
  status: "pending" | "approved" | "rejected" | "executed" | "failed";
  result: unknown;
  created_at: string;
  resolved_at: string | null;
}

export interface Automation {
  id: string;
  user_id: string;
  project_id: string | null;
  name: string;
  prompt: string;
  frequency: Frequency;
  run_hour: number;
  run_weekday: number;
  timezone: string;
  save_as_document: boolean;
  enabled: boolean;
  next_run_at: string | null;
  last_run_at: string | null;
  created_at: string;
}

export interface AutomationRun {
  id: string;
  automation_id: string;
  user_id: string;
  status: "running" | "succeeded" | "failed";
  output: string | null;
  error: string | null;
  document_id: string | null;
  started_at: string;
  finished_at: string | null;
}
