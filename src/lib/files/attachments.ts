import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FileRow } from "@/lib/types";
import type { UserPart } from "@/lib/ai/providers/types";
import { ALLOWED_MIME } from "./extract";

/** Convierte archivos en partes de mensaje. `native` descarga binarios (PDF/imagen) del storage. */
export async function filesToParts(db: SupabaseClient, files: FileRow[], native: boolean): Promise<UserPart[]> {
  return Promise.all(
    files.map(async (f): Promise<UserPart> => {
      const kind = ALLOWED_MIME[f.mime_type];
      if (native && (kind === "pdf" || kind === "image")) {
        const { data, error } = await db.storage.from("files").download(f.storage_path);
        if (!error && data) {
          const base64 = Buffer.from(await data.arrayBuffer()).toString("base64");
          if (kind === "pdf") return { type: "pdf", base64, name: f.name, fallbackText: f.extracted_text ?? "" };
          return { type: "image", base64, name: f.name, mediaType: f.mime_type as "image/png" };
        }
      }
      if (kind === "image") return { type: "text", text: `[Imagen adjunta: ${f.name}]` };
      return { type: "document_text", name: f.name, text: f.extracted_text ?? "(sin texto extraíble)" };
    }),
  );
}
