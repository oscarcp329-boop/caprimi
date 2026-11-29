import "server-only";
import { env } from "@/lib/env";
import type { ProviderId } from "@/lib/types";
import { ANTHROPIC_MODELS, DEFAULT_MODEL, type ModelOption } from "./models";

export interface ProviderCatalog {
  id: ProviderId;
  label: string;
  configured: boolean;
  models: ModelOption[];
}

/** Proveedores y modelos disponibles según las claves configuradas en el servidor. */
export function getCatalog(): ProviderCatalog[] {
  const openaiModels = (env.openaiModels() ?? DEFAULT_MODEL.openai)
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean)
    .map((id) => ({ id, label: id, description: "Modelo de OpenAI" }));
  const geminiModels = (env.geminiModels() ?? "gemini-2.5-flash,gemini-2.5-pro")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean)
    .map((id) => ({ id, label: id, description: "Modelo de Google Gemini" }));
  return [
    { id: "anthropic", label: "Anthropic Claude", configured: Boolean(env.anthropicKey()), models: ANTHROPIC_MODELS },
    { id: "openai", label: "OpenAI", configured: Boolean(env.openaiKey()), models: openaiModels },
    { id: "gemini", label: "Google Gemini", configured: Boolean(env.geminiKey()), models: geminiModels },
  ];
}

export function resolveModel(provider: ProviderId, model?: string | null): string {
  const cat = getCatalog().find((c) => c.id === provider);
  if (!cat) throw new Error("Proveedor desconocido");
  if (model && cat.models.some((m) => m.id === model)) return model;
  return cat.models[0]?.id ?? DEFAULT_MODEL[provider];
}
