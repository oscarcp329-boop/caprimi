import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { env, requireEnv } from "@/lib/env";
import { MAX_TOOL_STEPS, type AIProvider, type AgentRunInput, type HistoryMessage, type UserPart } from "./types";

type BetaBlockParam = Anthropic.Beta.BetaContentBlockParam;

function toBlocks(parts: UserPart[], native: boolean): BetaBlockParam[] {
  const blocks: BetaBlockParam[] = [];
  for (const p of parts) {
    if (p.type === "image") {
      blocks.push(
        native
          ? { type: "image", source: { type: "base64", media_type: p.mediaType, data: p.base64 } }
          : { type: "text", text: `[Imagen adjunta anteriormente: ${p.name}]` },
      );
    } else if (p.type === "pdf") {
      blocks.push(
        native
          ? { type: "document", title: p.name, source: { type: "base64", media_type: "application/pdf", data: p.base64 } }
          : { type: "document", title: p.name, source: { type: "text", media_type: "text/plain", data: p.fallbackText || "(sin texto extraíble)" } },
      );
    } else if (p.type === "document_text") {
      blocks.push({ type: "document", title: p.name, source: { type: "text", media_type: "text/plain", data: p.text || "(vacío)" } });
    }
  }
  // Los documentos van antes del texto (recomendación de la API).
  for (const p of parts) if (p.type === "text" && p.text.trim()) blocks.push({ type: "text", text: p.text });
  if (blocks.length === 0) blocks.push({ type: "text", text: "(mensaje vacío)" });
  return blocks;
}

function toMessages(history: HistoryMessage[]): Anthropic.Beta.BetaMessageParam[] {
  return history.map((m, i) => {
    const isLast = i === history.length - 1;
    if (m.role === "assistant") {
      const text = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
      return { role: "assistant", content: text || "(sin respuesta)" };
    }
    // Sólo el último mensaje del usuario lleva binarios (PDF/imagen); el historial usa texto extraído.
    return { role: "user", content: toBlocks(m.parts, isLast) };
  });
}

export const anthropicProvider: AIProvider = {
  async run(input: AgentRunInput) {
    const client = new Anthropic({ apiKey: requireEnv("anthropicKey"), baseURL: env.anthropicBaseUrl() });
    const messages = toMessages(input.messages);
    const tools: Anthropic.Beta.BetaTool[] = input.tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: z.toJSONSchema(t.schema) as Anthropic.Beta.BetaTool.InputSchema,
      eager_input_streaming: true,
    }));

    let finalText = "";
    let stopReason = "end_turn";

    for (let step = 0; step < MAX_TOOL_STEPS; step++) {
      const stream = client.beta.messages.stream(
        {
          model: input.model,
          max_tokens: input.maxTokens ?? 32000,
          system: [{ type: "text", text: input.system, cache_control: { type: "ephemeral" } }],
          messages,
          tools: tools.length ? tools : undefined,
          thinking: { type: "adaptive", display: "summarized" },
          output_config: { effort: input.effort ?? "medium" },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { signal: input.signal },
      );
      stream.on("text", (delta) => {
        finalText += delta;
        input.emit({ type: "text", delta });
      });
      stream.on("thinking", (delta) => input.emit({ type: "thinking", delta }));

      const message = await stream.finalMessage();
      stopReason = message.stop_reason ?? "end_turn";

      if (message.stop_reason === "refusal") {
        input.emit({ type: "notice", message: "El modelo declinó responder a esta solicitud." });
        break;
      }

      const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (message.stop_reason !== "tool_use" || toolUses.length === 0) break;

      if (message.stop_reason === "tool_use") {
        // Conservamos el contenido íntegro (incluidos bloques de razonamiento) dentro del turno.
        messages.push({ role: "assistant", content: message.content as BetaBlockParam[] });
        const results = await Promise.all(
          toolUses.map(async (tu) => {
            const r = await input.executeTool(tu.name, tu.input);
            return {
              type: "tool_result" as const,
              tool_use_id: tu.id,
              content: r.content,
              is_error: r.isError ?? false,
            };
          }),
        );
        messages.push({ role: "user", content: results });
        if (finalText && !finalText.endsWith("\n")) {
          finalText += "\n\n";
          input.emit({ type: "text", delta: "\n\n" });
        }
      }
    }
    return { text: finalText, stopReason };
  },
};
