import type { z } from "zod";

/** Partes de contenido neutrales, independientes del proveedor. */
export type UserPart =
  | { type: "text"; text: string }
  | { type: "image"; mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp"; base64: string; name: string }
  | { type: "pdf"; base64: string; name: string; fallbackText: string }
  | { type: "document_text"; name: string; text: string };

export interface HistoryMessage {
  role: "user" | "assistant";
  parts: UserPart[];
}

export interface ToolSpec {
  name: string;
  description: string;
  schema: z.ZodType;
}

export interface ToolCallResult {
  content: string;
  isError?: boolean;
}

export type AgentEvent =
  | { type: "text"; delta: string }
  | { type: "thinking"; delta: string }
  | { type: "tool_start"; name: string; label: string }
  | {
      type: "tool_end";
      name: string;
      label: string;
      status: "ok" | "error" | "pending_approval";
      summary?: string;
      actionId?: string;
    }
  | { type: "notice"; message: string };

export interface AgentRunInput {
  model: string;
  system: string;
  messages: HistoryMessage[];
  tools: ToolSpec[];
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  signal?: AbortSignal;
  emit: (event: AgentEvent) => void;
  executeTool: (name: string, rawInput: unknown) => Promise<ToolCallResult>;
}

export interface AgentRunResult {
  text: string;
  stopReason: string;
}

export interface AIProvider {
  run(input: AgentRunInput): Promise<AgentRunResult>;
}

export const MAX_TOOL_STEPS = 8;
