import "server-only";
import { GoogleGenAI, type Content, type FunctionDeclaration, type Part } from "@google/genai";
import { z } from "zod";
import { env, requireEnv } from "@/lib/env";
import { MAX_TOOL_STEPS, type AIProvider, type AgentRunInput, type HistoryMessage, type UserPart } from "./types";

function toParts(parts: UserPart[], native: boolean): Part[] {
  const out: Part[] = [];
  for (const p of parts) {
    if (p.type === "image") {
      out.push(native ? { inlineData: { mimeType: p.mediaType, data: p.base64 } } : { text: `[Imagen adjunta anteriormente: ${p.name}]` });
    } else if (p.type === "pdf") {
      // Gemini acepta PDF nativo; en el historial usamos el texto extraído.
      out.push(
        native
          ? { inlineData: { mimeType: "application/pdf", data: p.base64 } }
          : { text: `<documento nombre="${p.name}">\n${p.fallbackText || "(sin texto extraíble)"}\n</documento>` },
      );
    } else if (p.type === "document_text") {
      out.push({ text: `<documento nombre="${p.name}">\n${p.text}\n</documento>` });
    }
  }
  for (const p of parts) if (p.type === "text" && p.text.trim()) out.push({ text: p.text });
  return out.length ? out : [{ text: "(mensaje vacío)" }];
}

function toContents(history: HistoryMessage[]): Content[] {
  return history.map((m, i) =>
    m.role === "assistant"
      ? { role: "model", parts: [{ text: m.parts.map((p) => (p.type === "text" ? p.text : "")).join("") || "(sin respuesta)" }] }
      : { role: "user", parts: toParts(m.parts, i === history.length - 1) },
  );
}

/** Gemini usa un subconjunto de JSON Schema: eliminamos claves que no admite. */
function toGeminiSchema(schema: z.ZodType): unknown {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  const strip = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(strip);
    if (!node || typeof node !== "object") return node;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === "$schema" || k === "additionalProperties") continue;
      out[k] = strip(v);
    }
    return out;
  };
  return strip(json);
}

export const geminiProvider: AIProvider = {
  async run(input: AgentRunInput) {
    const ai = new GoogleGenAI({
      apiKey: requireEnv("geminiKey"),
      ...(env.geminiBaseUrl() ? { httpOptions: { baseUrl: env.geminiBaseUrl() } } : {}),
    });
    const contents = toContents(input.messages);
    const functionDeclarations: FunctionDeclaration[] = input.tools.map((t) => ({
      name: t.name,
      description: t.description,
      parametersJsonSchema: toGeminiSchema(t.schema),
    }));

    let finalText = "";
    let stopReason = "STOP";

    for (let step = 0; step < MAX_TOOL_STEPS; step++) {
      const stream = await ai.models.generateContentStream({
        model: input.model,
        contents,
        config: {
          systemInstruction: input.system,
          tools: functionDeclarations.length ? [{ functionDeclarations }] : undefined,
          thinkingConfig: { includeThoughts: true },
          maxOutputTokens: input.maxTokens ?? 32000,
          abortSignal: input.signal,
        },
      });

      // Guardamos las partes tal cual (incluidas las firmas de razonamiento) para devolverlas en el turno.
      const modelParts: Part[] = [];
      for await (const chunk of stream) {
        const cand = chunk.candidates?.[0];
        if (cand?.finishReason) stopReason = cand.finishReason;
        for (const part of cand?.content?.parts ?? []) {
          modelParts.push(part);
          if (part.text && part.thought) {
            input.emit({ type: "thinking", delta: part.text });
          } else if (part.text) {
            finalText += part.text;
            input.emit({ type: "text", delta: part.text });
          }
        }
      }

      if (stopReason === "SAFETY" || stopReason === "PROHIBITED_CONTENT" || stopReason === "BLOCKLIST") {
        input.emit({ type: "notice", message: "Gemini bloqueó la respuesta por sus filtros de seguridad." });
        break;
      }

      const calls = modelParts.filter((p) => p.functionCall?.name);
      if (calls.length === 0) break;

      contents.push({ role: "model", parts: modelParts });
      const responses = await Promise.all(
        calls.map(async (p) => {
          const fc = p.functionCall!;
          const r = await input.executeTool(fc.name!, fc.args ?? {});
          let payload: unknown = r.content;
          try {
            payload = JSON.parse(r.content);
          } catch {
            // texto plano
          }
          const part: Part = {
            functionResponse: {
              ...(fc.id ? { id: fc.id } : {}),
              name: fc.name,
              response: r.isError ? { error: r.content } : { result: payload },
            },
          };
          return part;
        }),
      );
      contents.push({ role: "user", parts: responses });
      if (finalText && !finalText.endsWith("\n")) {
        finalText += "\n\n";
        input.emit({ type: "text", delta: "\n\n" });
      }
    }
    return { text: finalText, stopReason };
  },
};
