import "server-only";
import OpenAI from "openai";
import { z } from "zod";
import { requireEnv } from "@/lib/env";
import { MAX_TOOL_STEPS, type AIProvider, type AgentRunInput, type HistoryMessage, type UserPart } from "./types";

type Msg = OpenAI.Chat.Completions.ChatCompletionMessageParam;
type Part = OpenAI.Chat.Completions.ChatCompletionContentPart;

function toParts(parts: UserPart[], native: boolean): Part[] {
  const out: Part[] = [];
  for (const p of parts) {
    if (p.type === "image") {
      out.push(
        native
          ? { type: "image_url", image_url: { url: `data:${p.mediaType};base64,${p.base64}` } }
          : { type: "text", text: `[Imagen adjunta anteriormente: ${p.name}]` },
      );
    } else if (p.type === "pdf") {
      out.push({ type: "text", text: `<documento nombre="${p.name}">\n${p.fallbackText || "(sin texto extraíble)"}\n</documento>` });
    } else if (p.type === "document_text") {
      out.push({ type: "text", text: `<documento nombre="${p.name}">\n${p.text}\n</documento>` });
    }
  }
  for (const p of parts) if (p.type === "text" && p.text.trim()) out.push({ type: "text", text: p.text });
  return out.length ? out : [{ type: "text", text: "(mensaje vacío)" }];
}

function toMessages(system: string, history: HistoryMessage[]): Msg[] {
  const msgs: Msg[] = [{ role: "system", content: system }];
  history.forEach((m, i) => {
    if (m.role === "assistant") {
      msgs.push({ role: "assistant", content: m.parts.map((p) => (p.type === "text" ? p.text : "")).join("") });
    } else {
      msgs.push({ role: "user", content: toParts(m.parts, i === history.length - 1) });
    }
  });
  return msgs;
}

export const openaiProvider: AIProvider = {
  async run(input: AgentRunInput) {
    const client = new OpenAI({ apiKey: requireEnv("openaiKey") });
    const messages = toMessages(input.system, input.messages);
    const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = input.tools.map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: z.toJSONSchema(t.schema) as Record<string, unknown>,
      },
    }));

    let finalText = "";
    let stopReason = "stop";

    for (let step = 0; step < MAX_TOOL_STEPS; step++) {
      const stream = await client.chat.completions.create(
        {
          model: input.model,
          messages,
          tools: tools.length ? tools : undefined,
          stream: true,
        },
        { signal: input.signal },
      );

      let text = "";
      const calls = new Map<number, { id: string; name: string; args: string }>();
      for await (const chunk of stream) {
        const choice = chunk.choices[0];
        if (!choice) continue;
        const delta = choice.delta;
        if (delta?.content) {
          text += delta.content;
          finalText += delta.content;
          input.emit({ type: "text", delta: delta.content });
        }
        for (const tc of delta?.tool_calls ?? []) {
          const cur = calls.get(tc.index) ?? { id: "", name: "", args: "" };
          if (tc.id) cur.id = tc.id;
          if (tc.function?.name) cur.name += tc.function.name;
          if (tc.function?.arguments) cur.args += tc.function.arguments;
          calls.set(tc.index, cur);
        }
        if (choice.finish_reason) stopReason = choice.finish_reason;
      }

      if (calls.size === 0) break;

      const toolCalls = [...calls.values()];
      messages.push({
        role: "assistant",
        content: text || null,
        tool_calls: toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.args } })),
      });
      const results = await Promise.all(
        toolCalls.map(async (c) => {
          let parsed: unknown;
          try {
            parsed = c.args ? JSON.parse(c.args) : {};
          } catch {
            return { id: c.id, content: "Error: argumentos JSON inválidos." };
          }
          const r = await input.executeTool(c.name, parsed);
          return { id: c.id, content: r.isError ? `Error: ${r.content}` : r.content };
        }),
      );
      for (const r of results) messages.push({ role: "tool", tool_call_id: r.id, content: r.content });
      if (finalText && !finalText.endsWith("\n")) {
        finalText += "\n\n";
        input.emit({ type: "text", delta: "\n\n" });
      }
    }
    return { text: finalText, stopReason };
  },
};
