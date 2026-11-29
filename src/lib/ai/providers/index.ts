import "server-only";
import type { ProviderId } from "@/lib/types";
import { anthropicProvider } from "./anthropic";
import { geminiProvider } from "./gemini";
import { openaiProvider } from "./openai";
import type { AIProvider } from "./types";

export function getProvider(id: ProviderId): AIProvider {
  switch (id) {
    case "openai":
      return openaiProvider;
    case "gemini":
      return geminiProvider;
    default:
      return anthropicProvider;
  }
}
export * from "./types";
