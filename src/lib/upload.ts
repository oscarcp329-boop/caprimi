"use client";
import { createClient } from "@/lib/supabase/client";

export const ACCEPT = ".pdf,.docx,.txt,.md,.csv,.json,image/png,image/jpeg,image/gif,image/webp";
const MAX = 20 * 1024 * 1024;

const EXT_MIME: Record<string, string> = {
  md: "text/markdown",
  csv: "text/csv",
  txt: "text/plain",
  json: "application/json",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export interface UploadedFile {
  id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
}

/** Sube a Supabase Storage (carpeta privada del usuario) y registra el archivo en el servidor. */
export async function uploadFile(file: File, userId: string, projectId?: string | null): Promise<UploadedFile> {
  if (file.size > MAX) throw new Error(`${file.name}: supera 20 MB`);
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mimeType = file.type || EXT_MIME[ext] || "application/octet-stream";
  const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-120);
  const path = `${userId}/${crypto.randomUUID()}-${safeName}`;

  const supabase = createClient();
  const { error } = await supabase.storage.from("files").upload(path, file, { contentType: mimeType, upsert: false });
  if (error) throw new Error(`${file.name}: ${error.message}`);

  const res = await fetch("/api/files/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ storagePath: path, name: file.name, mimeType, projectId: projectId ?? null }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${file.name}: ${json.error ?? "error al registrar"}`);
  return json.file as UploadedFile;
}

/** Lee un stream NDJSON y llama a onEvent por cada línea. */
export async function readNdjson(res: Response, onEvent: (e: Record<string, unknown>) => void) {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (line) onEvent(JSON.parse(line));
    }
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer));
}
