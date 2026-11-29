import { runAgent } from "@/lib/ai/agent";
import { getCatalog } from "@/lib/ai/catalog";
import type { AgentEvent, HistoryMessage } from "@/lib/ai/providers";
import { getUserOrNull } from "@/lib/auth";
import { filesToParts } from "@/lib/files/attachments";
import type { AttachmentRef, FileRow, MessageRow } from "@/lib/types";
import { truncate } from "@/lib/utils";
import { chatRequestSchema } from "@/lib/validation";

export const maxDuration = 300;

const HISTORY_LIMIT = 40;

export async function POST(request: Request) {
  const session = await getUserOrNull();
  if (!session) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { user, supabase } = session;

  const parsed = chatRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Solicitud inválida", details: parsed.error.issues }, { status: 400 });
  const body = parsed.data;

  const provider = getCatalog().find((c) => c.id === body.provider);
  if (!provider?.configured) {
    return Response.json(
      { error: `El proveedor ${body.provider} requiere configurar su API key en el servidor.`, code: "provider_not_configured" },
      { status: 400 },
    );
  }
  if (!provider.models.some((m) => m.id === body.model)) {
    return Response.json({ error: "Modelo no disponible" }, { status: 400 });
  }
  if (!body.message.trim() && body.fileIds.length === 0) {
    return Response.json({ error: "El mensaje está vacío" }, { status: 400 });
  }

  // 1. Conversación (existente o nueva)
  let conversationId = body.conversationId ?? null;
  let projectId = body.projectId ?? null;
  if (conversationId) {
    const { data: conv } = await supabase.from("conversations").select("id, project_id").eq("id", conversationId).single();
    if (!conv) return Response.json({ error: "Conversación no encontrada" }, { status: 404 });
    projectId = conv.project_id;
    await supabase.from("conversations").update({ provider: body.provider, model: body.model }).eq("id", conversationId);
  } else {
    if (projectId) {
      const { data: proj } = await supabase.from("projects").select("id").eq("id", projectId).single();
      if (!proj) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });
    }
    const title = truncate(body.message.trim().split("\n")[0] || "Conversación con archivos", 60);
    const { data: conv, error } = await supabase
      .from("conversations")
      .insert({ user_id: user.id, project_id: projectId, title, provider: body.provider, model: body.model })
      .select("id")
      .single();
    if (error || !conv) return Response.json({ error: "No se pudo crear la conversación" }, { status: 500 });
    conversationId = conv.id;
  }

  // 2. Archivos adjuntos (RLS garantiza que pertenecen al usuario)
  let attachedFiles: FileRow[] = [];
  if (body.fileIds.length) {
    const { data } = await supabase.from("files").select("*").in("id", body.fileIds);
    attachedFiles = (data ?? []) as FileRow[];
  }
  const attachments: AttachmentRef[] = attachedFiles.map((f) => ({
    id: f.id,
    name: f.name,
    mime_type: f.mime_type,
    size_bytes: f.size_bytes,
  }));

  // 3. Guardar mensaje del usuario
  const { error: insErr } = await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, user_id: user.id, role: "user", content: body.message, attachments });
  if (insErr) return Response.json({ error: "No se pudo guardar el mensaje" }, { status: 500 });

  // 4. Historial
  const { data: historyRows } = await supabase
    .from("messages")
    .select("id, role, content, attachments, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  const rows = ((historyRows ?? []) as MessageRow[]).reverse();
  // La API requiere empezar por un mensaje de usuario
  while (rows.length && rows[0].role !== "user") rows.shift();

  const historyFileIds = [...new Set(rows.slice(0, -1).flatMap((r) => r.attachments.map((a) => a.id)))];
  const { data: historyFiles } = historyFileIds.length
    ? await supabase.from("files").select("*").in("id", historyFileIds)
    : { data: [] as FileRow[] };
  const fileMap = new Map(((historyFiles ?? []) as FileRow[]).map((f) => [f.id, f]));

  const messages: HistoryMessage[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const isLast = i === rows.length - 1;
    if (r.role === "assistant") {
      messages.push({ role: "assistant", parts: [{ type: "text", text: r.content }] });
      continue;
    }
    const files = isLast ? attachedFiles : r.attachments.map((a) => fileMap.get(a.id)).filter((f): f is FileRow => Boolean(f));
    const fileParts = await filesToParts(supabase, files, isLast);
    messages.push({ role: "user", parts: [...fileParts, { type: "text", text: r.content }] });
  }

  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();

  // 5. Streaming NDJSON
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (obj: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
        } catch {
          closed = true;
        }
      };
      send({ type: "meta", conversationId, projectId });

      let partial = "";
      const emit = (e: AgentEvent) => {
        if (e.type === "text") partial += e.delta;
        send(e);
      };

      try {
        const result = await runAgent({
          db: supabase,
          userId: user.id,
          provider: body.provider,
          model: body.model,
          projectId,
          conversationId,
          messages,
          displayName: profile?.display_name,
          signal: request.signal,
          emit,
        });
        const { data: saved } = await supabase
          .from("messages")
          .insert({
            conversation_id: conversationId,
            user_id: user.id,
            role: "assistant",
            content: result.text || "(sin respuesta)",
            tool_events: result.toolEvents,
          })
          .select("id")
          .single();
        await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
        send({ type: "done", messageId: saved?.id });
      } catch (err) {
        const aborted = request.signal.aborted;
        if (partial.trim()) {
          await supabase.from("messages").insert({
            conversation_id: conversationId,
            user_id: user.id,
            role: "assistant",
            content: partial + (aborted ? "\n\n_(respuesta interrumpida)_" : ""),
          });
        }
        if (!aborted) {
          console.error("Error en chat", err);
          send({ type: "error", message: friendlyError(err) });
        }
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}

function friendlyError(err: unknown): string {
  const e = err as { status?: number; message?: string };
  if (e?.status === 401) return "La API key del proveedor no es válida.";
  if (e?.status === 429) return "Se ha alcanzado el límite de uso del proveedor. Inténtalo en unos segundos.";
  if (e?.status === 400) return `Solicitud rechazada por el proveedor: ${e.message ?? ""}`.slice(0, 300);
  if (e?.status && e.status >= 500) return "El proveedor de IA no está disponible en este momento.";
  return e?.message ? String(e.message).slice(0, 300) : "Error inesperado";
}
