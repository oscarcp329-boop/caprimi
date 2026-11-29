import { getUserOrNull } from "@/lib/auth";

/** Devuelve una URL firmada de corta duración para descargar el archivo. */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/[id]">) {
  const session = await getUserOrNull();
  if (!session) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await ctx.params;
  const { data: file } = await session.supabase.from("files").select("storage_path, name").eq("id", id).single();
  if (!file) return Response.json({ error: "No encontrado" }, { status: 404 });
  const { data, error } = await session.supabase.storage
    .from("files")
    .createSignedUrl(file.storage_path, 60, { download: file.name });
  if (error || !data) return Response.json({ error: "No se pudo generar el enlace" }, { status: 500 });
  return Response.redirect(data.signedUrl, 302);
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/files/[id]">) {
  const session = await getUserOrNull();
  if (!session) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await ctx.params;
  const { data: file } = await session.supabase.from("files").select("storage_path").eq("id", id).single();
  if (!file) return Response.json({ error: "No encontrado" }, { status: 404 });
  await session.supabase.storage.from("files").remove([file.storage_path]);
  await session.supabase.from("files").delete().eq("id", id);
  return Response.json({ ok: true });
}
