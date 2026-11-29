// Catálogo de modelos (seguro para cliente: no contiene secretos).
import type { ProviderId } from "@/lib/types";

export interface ModelOption {
  id: string;
  label: string;
  description: string;
}

export const ANTHROPIC_MODELS: ModelOption[] = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", description: "Máxima calidad para análisis y redacción" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", description: "Rápido y muy capaz" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", description: "Ultrarrápido y económico" },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2", description: "El más avanzado, para tareas complejas" },
];

export const DEFAULT_MODEL: Record<ProviderId, string> = {
  anthropic: "claude-opus-5-5",
  openai: "gpt-5",
  gemini: "gemini-2.5-flash",
};

export const PROVIDER_LABEL: Record<ProviderId, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  gemini: "Google Gemini",
};
