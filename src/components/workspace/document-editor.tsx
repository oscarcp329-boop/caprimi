"use client";
import {
  ArrowLeft,
  BarChart3,
  Check,
  ClipboardList,
  Download,
  Eye,
  FileStack,
  Lightbulb,
  Loader2,
  NotebookPen,
  PenLine,
  Presentation,
  Sparkles,
  Square,
  Table2,
  Trash2,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/input";
import { Markdown } from "@/components/ui/markdown";
import { deleteDocument, saveDocument } from "@/lib/actions/documents";
import type { DocumentKind, DocumentRow } from "@/lib/types";
import { readNdjson } from "@/lib/upload";
import { cn } from "@/lib/utils";

const ACTIONS = [
  { id: "draft", label: "Redactar", icon: PenLine },
  { id: "summarize", label: "Resumir", icon: NotebookPen },
  { id: "table", label: "Generar tabla", icon: Table2 },
  { id: "analyze", label: "Analizar", icon: BarChart3 },
  { id: "plan", label: "Plan de trabajo", icon: ClipboardList },
  { id: "ideas", label: "Ideas", icon: Lightbulb },
  { id: "report", label: "Informe", icon: Presentation },
  { id: "improve", label: "Mejorar texto", icon: Wand2 },
] as const;

type ActionId = (typeof ACTIONS)[number]["id"];

interface Props {
  doc: DocumentRow;
  userId: string;
  projects: { id: string; name: string; color: string }[];
  sourceDocs: { id: string; title: string }[];
  sourceFiles: { id: string; name: string; mime_type: string }[];
  aiConfigured: boolean;
}

export function DocumentEditor({ doc, projects, sourceDocs, sourceFiles, aiConfigured }: Props) {
  const [title, setTitle] = useState(doc.title);
  const [content, setContent] = useState(doc.content);
  const [kind, setKind] = useState<DocumentKind>(doc.kind);
  const [projectId, setProjectId] = useState<string | null>(doc.project_id);
  const [view, setView] = useState<"edit" | "preview">(doc.content ? "preview" : "edit");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty">("saved");
  const [, startSave] = useTransition();

  const [action, setAction] = useState<ActionId>("draft");
  const [instructions, setInstructions] = useState("");
  const [srcDocs, setSrcDocs] = useState<string[]>([]);
  const [srcFiles, setSrcFiles] = useState<string[]>([]);
  const [output, setOutput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const first = useRef(true);

  // Autoguardado con debounce
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSaveState("dirty");
    const t = setTimeout(() => {
      setSaveState("saving");
      startSave(async () => {
        const res = await saveDocument(doc.id, { title: title || "Sin título", content, kind, project_id: projectId });
        setSaveState(res.ok ? "saved" : "dirty");
      });
    }, 800);
    return () => clearTimeout(t);
  }, [title, content, kind, projectId, doc.id]);

  async function generate() {
    setGenerating(true);
    setGenError(null);
    setOutput("");
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch("/api/workspace/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          instructions,
          currentContent: content,
          sourceDocumentIds: srcDocs,
          sourceFileIds: srcFiles,
          projectId,
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Error ${res.status}`);
      await readNdjson(res, (e) => {
        if (e.type === "text") setOutput((o) => o + (e.delta as string));
        if (e.type === "error" || e.type === "notice") setGenError(e.message as string);
      });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setGenError((e as Error).message);
    } finally {
      setGenerating(false);
      abortRef.current = null;
    }
  }

  function applyOutput(mode: "replace" | "append") {
    setContent((c) => (mode === "replace" || !c.trim() ? output : `${c.trimEnd()}\n\n${output}`));
    setOutput("");
    setView("preview");
  }

  function exportMd() {
    const blob = new Blob([`# ${title}\n\n${content}`], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${title.replace(/[^\w\- ]+/g, "").trim() || "documento"}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return (
    <div className="flex min-h-[calc(100dvh-3rem)] flex-col md:min-h-dvh xl:flex-row">
      {/* Editor */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
          <Link href="/workspace" className="rounded-md p-1 text-muted hover:bg-hover hover:text-fg" aria-label="Volver">
            <ArrowLeft size={15} />
          </Link>
          <span className="text-xs text-subtle">
            {saveState === "saved" ? (
              <span className="inline-flex items-center gap-1">
                <Check size={12} /> Guardado
              </span>
            ) : saveState === "saving" ? (
              "Guardando…"
            ) : (
              "Cambios sin guardar"
            )}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <div className="flex rounded-md border border-border p-0.5">
              {(["edit", "preview"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  className={cn("rounded px-2 py-0.5 text-xs", view === v ? "bg-active text-fg" : "text-muted hover:text-fg")}
                >
                  {v === "edit" ? "Editar" : "Vista previa"}
                </button>
              ))}
            </div>
            <Button variant="ghost" size="icon" onClick={exportMd} aria-label="Exportar Markdown" title="Exportar .md">
              <Download size={14} />
            </Button>
            <form action={deleteDocument.bind(null, doc.id)}>
              <button
                type="submit"
                onClick={(e) => !confirm("¿Eliminar este documento?") && e.preventDefault()}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-danger"
                aria-label="Eliminar documento"
              >
                <Trash2 size={14} />
              </button>
            </form>
          </div>
        </div>

        <div className="mx-auto w-full max-w-3xl flex-1 px-6 py-8">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-transparent text-2xl font-semibold tracking-tight placeholder:text-subtle focus:outline-none"
            placeholder="Título"
            maxLength={200}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Select value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)} className="h-7 w-auto text-xs" aria-label="Tipo">
              <option value="document">Documento</option>
              <option value="report">Informe</option>
              <option value="plan">Plan</option>
              <option value="summary">Resumen</option>
              <option value="note">Nota</option>
            </Select>
            <Select value={projectId ?? ""} onChange={(e) => setProjectId(e.target.value || null)} className="h-7 w-auto text-xs" aria-label="Proyecto">
              <option value="">Sin proyecto</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="mt-6">
            {view === "edit" ? (
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Escribe en Markdown… o usa el panel de IA para generar contenido."
                className="min-h-[60vh] w-full resize-none bg-transparent font-mono text-sm leading-relaxed placeholder:text-subtle focus:outline-none"
              />
            ) : content ? (
              <div onDoubleClick={() => setView("edit")}>
                <Markdown>{content}</Markdown>
              </div>
            ) : (
              <button onClick={() => setView("edit")} className="text-sm text-subtle">
                Documento vacío — haz clic para escribir.
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Panel IA */}
      <aside className="w-full shrink-0 border-t border-border bg-elev xl:w-[380px] xl:border-l xl:border-t-0">
        <div className="flex h-12 items-center gap-2 border-b border-border px-4">
          <Sparkles size={15} className="text-accent" />
          <h2 className="text-sm font-medium">Asistente de documentos</h2>
        </div>
        <div className="space-y-4 p-4">
          {!aiConfigured && (
            <p className="rounded-lg border border-warning/25 bg-warning/5 p-3 text-xs text-warning">
              Requiere configurar ANTHROPIC_API_KEY, OPENAI_API_KEY o GEMINI_API_KEY en el servidor.
            </p>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            {ACTIONS.map((a) => (
              <button
                key={a.id}
                onClick={() => setAction(a.id)}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors",
                  action === a.id ? "border-accent/40 bg-accent-soft text-fg" : "border-border text-muted hover:bg-hover hover:text-fg",
                )}
              >
                <a.icon size={13} className={action === a.id ? "text-accent" : ""} /> {a.label}
              </button>
            ))}
          </div>
          <Textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={4}
            placeholder="Instrucciones: tema, tono, longitud, público, formato…"
          />

          {(sourceDocs.length > 0 || sourceFiles.length > 0) && (
            <details className="rounded-lg border border-border">
              <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-xs text-muted">
                <FileStack size={13} /> Fuentes ({srcDocs.length + srcFiles.length} seleccionadas)
              </summary>
              <div className="max-h-56 space-y-0.5 overflow-y-auto border-t border-border p-2">
                {sourceFiles.map((f) => (
                  <label key={f.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-hover">
                    <input type="checkbox" checked={srcFiles.includes(f.id)} onChange={() => toggle(srcFiles, setSrcFiles, f.id)} className="accent-[var(--accent)]" />
                    <span className="truncate">📎 {f.name}</span>
                  </label>
                ))}
                {sourceDocs.map((d) => (
                  <label key={d.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-hover">
                    <input type="checkbox" checked={srcDocs.includes(d.id)} onChange={() => toggle(srcDocs, setSrcDocs, d.id)} className="accent-[var(--accent)]" />
                    <span className="truncate">📄 {d.title}</span>
                  </label>
                ))}
              </div>
            </details>
          )}

          {generating ? (
            <Button variant="secondary" className="w-full" onClick={() => abortRef.current?.abort()}>
              <Square size={11} fill="currentColor" /> Detener
            </Button>
          ) : (
            <Button className="w-full" onClick={generate} disabled={!aiConfigured}>
              <Sparkles size={14} /> Generar
            </Button>
          )}
          {genError && <p className="text-xs text-danger">{genError}</p>}

          {(output || generating) && (
            <div className="rounded-xl border border-border bg-panel">
              <div className="flex items-center justify-between border-b border-border px-3 py-2">
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  {generating ? <Loader2 size={12} className="animate-spin" /> : <Eye size={12} />} Resultado
                </span>
                {!generating && output && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setOutput("")}>
                      Descartar
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => applyOutput("append")}>
                      Añadir
                    </Button>
                    <Button size="sm" onClick={() => applyOutput("replace")}>
                      Reemplazar
                    </Button>
                  </div>
                )}
              </div>
              <div className="max-h-[50vh] overflow-y-auto p-3">
                <Markdown className="text-sm">{output || "…"}</Markdown>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
