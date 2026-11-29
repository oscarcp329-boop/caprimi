import { getUserOrNull } from "@/lib/auth";
import { ALLOWED_MIME, MAX_FILE_BYTES, extractText, sniffMatches } from "@/lib/files/extract";
import { registerFileSchema } from "@/lib/validation";

export const maxDuration = 60;

/**
 * El navegador sube el binario directamente a Supabase Storage (carpeta {user_id}/,
 * protegida por políticas) para evitar el límite de tamaño de las funciones de Vercel.
 * Aquí validamos el archivo real, extraemos su texto y lo registramos.
 */
export async function POST(request: Request) {
  const session = await getUserOrNull();
  if (!session) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { user, supabase } = session;

  const parsed = registerFileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Solicitud inválida" }, { status: 400 });
  const { storagePath, name, mimeType, projectId } = parsed.data;

  if (!storagePath.startsWith(`${user.id}/`) || storagePath.includes("..")) {
    return Response.json({ error: "Ruta no permitida" }, { status: 403 });
  }
  const kind = ALLOWED_MIME[mimeType];
  const remove = () => supabase.storage.from("files").remove([storagePath]);
  if (!kind) {
    await remove();
    return Response.json({ error: "Tipo de archivo no soportado. Usa PDF, DOCX, TXT, MD, CSV o imágenes." }, { status: 415 });
  }

  const { data: blob, error: dlErr } = await supabase.storage.from("files").download(storagePath);
  if (dlErr || !blob) return Response.json({ error: "No se encontró el archivo subido" }, { status: 404 });
  const buf = Buffer.from(await blob.arrayBuffer());

  if (buf.length > MAX_FILE_BYTES) {
    await remove();
    return Response.json({ error: "El archivo supera 20 MB" }, { status: 413 });
  }
  if (!sniffMatches(kind, buf)) {
    await remove();
    return Response.json({ error: "El contenido del archivo no coincide con su tipo" }, { status: 415 });
  }

  const extracted = kind === "image" ? null : await extractText(kind, buf);
  const { data, error } = await supabase
    .from("files")
    .insert({
      user_id: user.id,
      project_id: projectId ?? null,
      name,
      mime_type: mimeType,
      size_bytes: buf.length,
      storage_path: storagePath,
      extracted_text: extracted,
    })
    .select("id, name, mime_type, size_bytes, created_at")
    .single();
  if (error) {
    await remove();
    return Response.json({ error: "No se pudo registrar el archivo" }, { status: 500 });
  }
  return Response.json({ file: data, extractedChars: extracted?.length ?? 0 });
}
