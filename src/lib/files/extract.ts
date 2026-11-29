import "server-only";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_TEXT_CHARS = 300_000;

export const ALLOWED_MIME: Record<string, "pdf" | "docx" | "text" | "image"> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "text",
  "text/markdown": "text",
  "text/csv": "text",
  "application/json": "text",
  "image/png": "image",
  "image/jpeg": "image",
  "image/gif": "image",
  "image/webp": "image",
};

/** Comprueba la firma real del archivo (magic bytes) para no fiarse sólo del MIME declarado. */
export function sniffMatches(kind: string, buf: Buffer) {
  const hex = buf.subarray(0, 12).toString("hex");
  switch (kind) {
    case "pdf":
      return buf.subarray(0, 5).toString("latin1") === "%PDF-";
    case "docx":
      return hex.startsWith("504b0304");
    case "image":
      return (
        hex.startsWith("89504e47") || // png
        hex.startsWith("ffd8ff") || // jpeg
        hex.startsWith("47494638") || // gif
        (hex.startsWith("52494646") && buf.subarray(8, 12).toString("latin1") === "WEBP")
      );
    case "text":
      return !buf.subarray(0, 4096).includes(0);
    default:
      return false;
  }
}

export async function extractText(kind: string, buf: Buffer): Promise<string | null> {
  try {
    if (kind === "pdf") {
      const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const { text } = await pdfText(pdf, { mergePages: true });
      return (Array.isArray(text) ? text.join("\n\n") : text).slice(0, MAX_TEXT_CHARS);
    }
    if (kind === "docx") {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: buf });
      return value.slice(0, MAX_TEXT_CHARS);
    }
    if (kind === "text") return buf.toString("utf8").slice(0, MAX_TEXT_CHARS);
  } catch (err) {
    console.error("Error extrayendo texto", err);
  }
  return null;
}
