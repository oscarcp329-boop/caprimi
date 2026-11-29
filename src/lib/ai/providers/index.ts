import "server-only";
import type { ProviderId } from "@/lib/types";
import { anthropicProvider } from "./anthropic";
import { openaiProvider } from "./openai";
import type { AIProvider } from "./types";

export function getProvider(id: ProviderId): AIProvider {
  return id === "openai" ? openaiProvider : anthropicProvider;
}
export * from "./types";
