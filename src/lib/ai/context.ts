import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ToolDefinition } from "./tools/registry";

const BASE_PROMPT = `Eres Capri, un asistente personal inteligente, preciso y proactivo.
- Responde en el idioma del usuario (por defecto, español), con formato Markdown claro: títulos breves, listas y tablas cuando aporten.
- Usa las herramientas disponibles para consultar o modificar datos reales del usuario en lugar de suponer. Nunca inventes resultados de herramientas.
- Las acciones externas (enviar correos, crear eventos, controlar música) pueden requerir aprobación del usuario: si una herramienta indica que está pendiente de aprobación, díselo con claridad.
- Guarda en memoria sólo información duradera y útil (preferencias, objetivos, datos estables), nunca secretos ni contraseñas.
- Cuando analices documentos adjuntos, cita las secciones relevantes y distingue entre lo que dice el documento y tus conclusiones.
- Si el usuario pide un entregable largo (informe, plan, resumen) ofrécelo también como documento del Workspace con la herramienta create_document.`;

export async function buildSystemPrompt(opts: {
  db: SupabaseClient;
  userId: string;
  projectId: string | null;
  tools: ToolDefinition[];
  displayName?: string | null;
  extra?: string;
}) {
  const { db, userId, projectId } = opts;

  const memQuery = db
    .from("memories")
    .select("category, content, project_id")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(80);
  const { data: memories } = projectId
    ? await memQuery.or(`project_id.is.null,project_id.eq.${projectId}`)
    : await memQuery.is("project_id", null);

  const sections: string[] = [BASE_PROMPT];
  sections.push(`Fecha actual: ${new Date().toISOString().slice(0, 10)}.`);
  if (opts.displayName) sections.push(`El usuario se llama ${opts.displayName}.`);

  if (memories && memories.length) {
    sections.push(
      "<memoria_del_usuario>\n" +
        memories.map((m) => `- [${m.category}${m.project_id ? ", proyecto" : ""}] ${m.content}`).join("\n") +
        "\n</memoria_del_usuario>",
    );
  }

  if (projectId) {
    const [{ data: project }, { data: tasks }, { data: docs }, { data: files }] = await Promise.all([
      db.from("projects").select("id, name, description, status").eq("id", projectId).eq("user_id", userId).single(),
      db
        .from("tasks")
        .select("id, title, status, priority, due_date")
        .eq("project_id", projectId)
        .eq("user_id", userId)
        .neq("status", "done")
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(40),
      db.from("documents").select("id, title, kind").eq("project_id", projectId).eq("user_id", userId).limit(40),
      db.from("files").select("id, name, mime_type").eq("project_id", projectId).eq("user_id", userId).limit(40),
    ]);
    if (project) {
      sections.push(
        [
          `<proyecto_actual id="${project.id}">`,
          `Nombre: ${project.name}`,
          `Estado: ${project.status}`,
          project.description ? `Descripción: ${project.description}` : null,
          tasks?.length
            ? "Tareas abiertas:\n" +
              tasks.map((t) => `- (${t.id}) ${t.title} · ${t.status} · prioridad ${t.priority}${t.due_date ? ` · entrega ${t.due_date}` : ""}`).join("\n")
            : "Sin tareas abiertas.",
          docs?.length ? "Documentos (usa read_document):\n" + docs.map((d) => `- (${d.id}) ${d.title} [${d.kind}]`).join("\n") : null,
          files?.length ? "Archivos (usa read_file):\n" + files.map((f) => `- (${f.id}) ${f.name}`).join("\n") : null,
          "</proyecto_actual>",
        ]
          .filter(Boolean)
          .join("\n"),
      );
    }
  }

  const integrationTools = opts.tools.filter((t) => t.integration);
  sections.push(
    integrationTools.length
      ? `Integraciones conectadas: ${[...new Set(integrationTools.map((t) => t.integration))].join(", ")}.`
      : "No hay integraciones externas conectadas. Si el usuario pide algo de Calendar, Gmail, Drive o Spotify, indícale que las conecte en la sección Integraciones.",
  );
  if (opts.extra) sections.push(opts.extra);
  return sections.join("\n\n");
}
