"use client";
import { Download, FileText, Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import type { FileRow } from "@/lib/types";
import { ACCEPT, uploadFile } from "@/lib/upload";
import { formatBytes, formatRelative } from "@/lib/utils";

export function FileList({ files, userId, projectId }: { files: Pick<FileRow, "id" | "name" | "mime_type" | "size_bytes" | "created_at">[]; userId: string; projectId: string | null }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFiles(list: FileList) {
    setBusy(true);
    setError(null);
    try {
      for (const f of Array.from(list)) await uploadFile(f, userId, projectId);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar este archivo?")) return;
    await fetch(`/api/files/${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-subtle">PDF, DOCX, TXT, MD, CSV e imágenes · máx. 20 MB. El texto se extrae para que la IA lo use como contexto.</p>
        <input ref={ref} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => e.target.files && onFiles(e.target.files)} />
        <Button variant="outline" size="sm" onClick={() => ref.current?.click()} disabled={busy}>
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />} Subir
        </Button>
      </div>
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}
      {files.length === 0 ? (
        <EmptyState icon={<FileText size={18} />} title="Sin archivos" description="Sube documentos para analizarlos y resumirlos con la IA." />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-elev">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-4 py-2.5">
              {f.mime_type.startsWith("image/") ? <ImageIcon size={15} className="text-accent" /> : <FileText size={15} className="text-accent" />}
              <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
              <span className="hidden text-xs text-subtle sm:inline">{formatBytes(f.size_bytes)}</span>
              <span className="hidden text-xs text-subtle sm:inline">{formatRelative(f.created_at)}</span>
              <a href={`/api/files/${f.id}`} className="rounded p-1 text-muted hover:bg-hover hover:text-fg" aria-label="Descargar">
                <Download size={14} />
              </a>
              <button onClick={() => remove(f.id)} className="rounded p-1 text-muted hover:bg-hover hover:text-danger" aria-label="Eliminar">
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
