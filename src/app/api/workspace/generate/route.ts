import { runAgent } from "@/lib/ai/agent";
import { getCatalog, resolveModel } from "@/lib/ai/catalog";
import type { UserPart } from "@/lib/ai/providers";
import { getUserOrNull } from "@/lib/auth";
import { filesToParts } from "@/lib/files/attachments";
import type { FileRow, ProviderId } from "@/lib/types";
import { workspaceGenerateSchema } from "@/lib/validation";

export const maxDuration = 300;

const ACTIONS: Record<string, string> = {
  draft: "Redacta un documento completo y bien estructurado según las instrucciones.",
  summarize: "Convierte el material fuente en un resumen ejecutivo: puntos clave, decisiones, riesgos y próximos pasos.",
  table: "Genera una o varias tablas Markdown que organicen la información de forma útil. Añade una breve explicación.",
  analyze: "Analiza la información: hallazgos principales, patrones, puntos débiles, oportunidades y recomendaciones justificadas.",
  plan: "Crea un plan de trabajo detallado: objetivos, fases, tareas con responsables sugeridos, plazos estimados, dependencias y riesgos. Incluye una tabla de cronograma.",
  ideas: "Genera ideas originales y accionables, agrupadas por categoría, con una breve valoración de impacto y esfuerzo.",
  report: "Prepara un informe profesional: resumen ejecutivo, contexto, análisis, conclusiones y recomendaciones, con tono formal.",
  improve: "Mejora el documento actual: claridad, estructura, estilo y corrección, manteniendo el contenido y la intención.",
};

export async function POST(request: Request) {
  const session = await getUserOrNull();
  if (!session) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { user, supabase } = session;

  const parsed = workspaceGenerateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Solicitud inválida" }, { status: 400 });
  const body = parsed.data;

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, default_provider, default_model")
    .eq("id", user.id)
    .single();
  const catalog = getCatalog();
  let provider = (profile?.default_provider ?? "anthropic") as ProviderId;
  if (!catalog.find((c) => c.id === provider)?.configured) provider = catalog.find((c) => c.configured)?.id ?? provider;
  if (!catalog.find((c) => c.id === provider)?.configured) {
    return Response.json({ error: "Configura ANTHROPIC_API_KEY, OPENAI_API_KEY o GEMINI_API_KEY para usar el Workspace.", code: "provider_not_configured" }, { status: 400 });
  }
  const model = resolveModel(provider, profile?.default_model);

  const parts: UserPart[] = [];
  if (body.sourceDocumentIds.length) {
    const { data: docs } = await supabase.from("documents").select("title, content").in("id", body.sourceDocumentIds);
    for (const d of docs ?? []) parts.push({ type: "document_text", name: d.title, text: d.content });
  }
  if (body.sourceFileIds.length) {
    const { data: files } = await supabase.from("files").select("*").in("id", body.sourceFileIds);
    parts.push(...(await filesToParts(supabase, (files ?? []) as FileRow[], true)));
  }
  if (body.currentContent.trim()) parts.push({ type: "document_text", name: "Documento actual", text: body.currentContent });
  parts.push({
    type: "text",
    text: `${ACTIONS[body.action]}\n\nInstrucciones del usuario: ${body.instructions || "(ninguna adicional)"}\n\nDevuelve únicamente el contenido del documento en Markdown, sin preámbulos.`,
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(o) + "\n"));
        } catch {}
      };
      try {
        await runAgent({
          db: supabase,
          userId: user.id,
          provider,
          model,
          projectId: body.projectId ?? null,
          conversationId: null,
          messages: [{ role: "user", parts }],
          displayName: profile?.display_name,
          effort: "high",
          noTools: true,
          systemExtra: "Modo Workspace: produces documentos profesionales en Markdown listos para usar.",
          signal: request.signal,
          emit: (e) => {
            if (e.type === "text" || e.type === "notice") send(e);
          },
        });
        send({ type: "done" });
      } catch (err) {
        if (!request.signal.aborted) send({ type: "error", message: (err as Error)?.message ?? "Error" });
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
