"use client";
import {
  ArrowUp,
  Brain,
  ChevronDown,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Square,
  Wrench,
  X,
  AlertTriangle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { ApprovalCard, type ApprovalStatus } from "@/components/approval-card";
import { Markdown } from "@/components/ui/markdown";
import { Logo } from "@/components/logo";
import type { ProviderCatalogClient } from "@/components/chat/types";
import type { AttachmentRef, MessageRow, ProviderId, ToolEvent } from "@/lib/types";
import { ACCEPT, readNdjson, uploadFile, type UploadedFile } from "@/lib/upload";
import { cn, formatBytes } from "@/lib/utils";

interface UIMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments: AttachmentRef[];
  toolEvents: ToolEvent[];
  thinking?: string;
  streaming?: boolean;
  error?: string;
  notice?: string;
}

interface Props {
  userId: string;
  conversationId: string | null;
  projectId: string | null;
  projectName?: string | null;
  projects: { id: string; name: string; color: string }[];
  initialMessages: MessageRow[];
  catalog: ProviderCatalogClient[];
  defaultProvider: ProviderId;
  defaultModel: string;
  actionStatuses: Record<string, ApprovalStatus>;
}

const SUGGESTIONS = [
  "Resume mis tareas pendientes y propón prioridades para hoy",
  "Crea un plan de trabajo para lanzar una landing page en 2 semanas",
  "¿Qué tengo en el calendario esta semana?",
  "Analiza el documento que adjunto y extrae los puntos clave",
];

export function ChatView(props: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<UIMessage[]>(() =>
    props.initialMessages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      attachments: m.attachments ?? [],
      toolEvents: m.tool_events ?? [],
    })),
  );
  const [input, setInput] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [conversationId, setConversationId] = useState(props.conversationId);
  const [projectId, setProjectId] = useState(props.projectId);
  const [provider, setProvider] = useState<ProviderId>(props.defaultProvider);
  const [model, setModel] = useState(props.defaultModel);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stickToBottom = useRef(true);

  const providerInfo = props.catalog.find((c) => c.id === provider);
  const anyConfigured = props.catalog.some((c) => c.configured);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 240) + "px";
  }, [input]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const addFiles = useCallback(
    async (list: FileList | File[]) => {
      setUploadError(null);
      const arr = Array.from(list).slice(0, 10 - files.length);
      setUploading((n) => n + arr.length);
      await Promise.all(
        arr.map(async (f) => {
          try {
            const up = await uploadFile(f, props.userId, projectId);
            setFiles((prev) => [...prev, up]);
          } catch (e) {
            setUploadError((e as Error).message);
          } finally {
            setUploading((n) => n - 1);
          }
        }),
      );
    },
    [files.length, props.userId, projectId],
  );

  const patchLast = (fn: (m: UIMessage) => UIMessage) =>
    setMessages((prev) => {
      const copy = [...prev];
      copy[copy.length - 1] = fn(copy[copy.length - 1]);
      return copy;
    });

  async function send(text = input) {
    if (busy || uploading > 0) return;
    if (!text.trim() && files.length === 0) return;
    const attachments: AttachmentRef[] = files.map((f) => ({ id: f.id, name: f.name, mime_type: f.mime_type, size_bytes: f.size_bytes }));
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: text, attachments, toolEvents: [] },
      { id: crypto.randomUUID(), role: "assistant", content: "", attachments: [], toolEvents: [], streaming: true },
    ]);
    setInput("");
    setFiles([]);
    setBusy(true);
    stickToBottom.current = true;

    const controller = new AbortController();
    abortRef.current = controller;
    let newConversation: string | null = null;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, projectId, message: text, fileIds: attachments.map((a) => a.id), provider, model }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error ?? `Error ${res.status}`);
      }
      await readNdjson(res, (e) => {
        switch (e.type) {
          case "meta":
            if (!conversationId) newConversation = e.conversationId as string;
            setConversationId(e.conversationId as string);
            break;
          case "text":
            patchLast((m) => ({ ...m, content: m.content + (e.delta as string) }));
            break;
          case "thinking":
            patchLast((m) => ({ ...m, thinking: (m.thinking ?? "") + (e.delta as string) }));
            break;
          case "tool_start":
            patchLast((m) => ({
              ...m,
              toolEvents: [...m.toolEvents, { name: e.name as string, label: e.label as string, status: "ok", summary: "__running__" }],
            }));
            break;
          case "tool_end":
            patchLast((m) => {
              const evs = [...m.toolEvents];
              const idx = evs.findLastIndex((t) => t.name === e.name && t.summary === "__running__");
              const ev: ToolEvent = {
                name: e.name as string,
                label: e.label as string,
                status: e.status as ToolEvent["status"],
                summary: e.summary as string | undefined,
                actionId: e.actionId as string | undefined,
              };
              if (idx >= 0) evs[idx] = ev;
              else evs.push(ev);
              return { ...m, toolEvents: evs };
            });
            break;
          case "notice":
            patchLast((m) => ({ ...m, notice: e.message as string }));
            break;
          case "error":
            patchLast((m) => ({ ...m, error: e.message as string }));
            break;
        }
      });
    } catch (err) {
      if ((err as Error).name !== "AbortError") patchLast((m) => ({ ...m, error: (err as Error).message }));
    } finally {
      patchLast((m) => ({ ...m, streaming: false }));
      abortRef.current = null;
      if (newConversation) {
        // Navegamos a la URL definitiva; el compositor sigue bloqueado hasta que la
        // vista de la conversación monte (evita perder texto o adjuntos en curso).
        const url = `/chat/${newConversation}`;
        startTransition(() => {
          router.replace(url);
          router.refresh();
        });
      } else {
        setBusy(false);
        router.refresh();
      }
    }
  }

  const empty = messages.length === 0;

  return (
    <div
      className="flex h-[calc(100dvh-3rem)] flex-col md:h-dvh"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length && !busy) addFiles(e.dataTransfer.files);
      }}
    >
      {/* Cabecera */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        {props.projectName || projectId ? (
          <Link href={`/projects/${projectId}`} className="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs text-muted hover:bg-hover">
            <span className="h-2 w-2 rounded-sm" style={{ background: props.projects.find((p) => p.id === projectId)?.color ?? "var(--accent)" }} />
            {props.projectName ?? props.projects.find((p) => p.id === projectId)?.name}
          </Link>
        ) : (
          <span className="text-xs text-subtle">Conversación general</span>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <ModelPicker
            catalog={props.catalog}
            provider={provider}
            model={model}
            onChange={(p, m) => {
              setProvider(p);
              setModel(m);
            }}
          />
        </div>
      </header>

      {/* Mensajes */}
      <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
        {empty ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center px-4 text-center animate-fade-in">
            <Logo size={36} />
            <h2 className="mt-4 text-xl font-semibold tracking-tight">¿En qué te ayudo hoy?</h2>
            <p className="mt-1 text-sm text-muted">Pregunta, adjunta documentos o pide que gestione tus proyectos.</p>
            {!anyConfigured && (
              <div className="mt-5 rounded-xl border border-warning/25 bg-warning/5 px-4 py-3 text-left text-sm">
                <p className="font-medium text-warning">Requiere configurar una API de IA</p>
                <p className="mt-1 text-muted">
                  Añade <code className="font-mono">ANTHROPIC_API_KEY</code>, <code className="font-mono">OPENAI_API_KEY</code> o{" "}
                  <code className="font-mono">GEMINI_API_KEY</code> en las variables de entorno del servidor.
                </p>
              </div>
            )}
            {!props.conversationId && (
              <div className="mt-6 w-full max-w-md text-left">
                <label className="mb-1.5 block text-xs text-subtle">Proyecto (contexto de la conversación)</label>
                <select
                  value={projectId ?? ""}
                  onChange={(e) => setProjectId(e.target.value || null)}
                  className="h-9 w-full rounded-lg border border-border bg-elev px-3 text-sm"
                >
                  <option value="">Sin proyecto</option>
                  {props.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  disabled={!providerInfo?.configured}
                  className="rounded-xl border border-border bg-elev px-3.5 py-3 text-left text-sm text-muted transition-colors hover:border-border-strong hover:bg-hover hover:text-fg disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} actionStatuses={props.actionStatuses} />
            ))}
          </div>
        )}
      </div>

      {/* Compositor */}
      <div className="shrink-0 px-4 pb-4">
        <div className="mx-auto max-w-3xl">
          {uploadError && <p className="mb-2 text-xs text-danger">{uploadError}</p>}
          <div className="rounded-2xl border border-border bg-elev shadow-[var(--shadow)] transition-colors focus-within:border-border-strong">
            {(files.length > 0 || uploading > 0) && (
              <div className="flex flex-wrap gap-2 px-3 pt-3">
                {files.map((f) => (
                  <AttachmentChip key={f.id} file={f} onRemove={() => setFiles((prev) => prev.filter((x) => x.id !== f.id))} />
                ))}
                {uploading > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-panel px-2.5 py-1.5 text-xs text-muted">
                    <Loader2 size={12} className="animate-spin" /> Procesando {uploading}…
                  </span>
                )}
              </div>
            )}
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
              onPaste={(e) => {
                if (e.clipboardData.files.length) {
                  e.preventDefault();
                  addFiles(e.clipboardData.files);
                }
              }}
              rows={1}
              placeholder={providerInfo?.configured ? "Escribe un mensaje…  (Shift + Enter para nueva línea)" : "Configura la API de este proveedor para chatear"}
              className="block max-h-60 w-full resize-none bg-transparent px-4 pb-2 pt-3.5 text-[15px] placeholder:text-subtle focus:outline-none"
            />
            <div className="flex items-center gap-1 px-2.5 pb-2.5">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
                className="rounded-lg p-2 text-muted transition-colors hover:bg-hover hover:text-fg"
                title="Adjuntar PDF, DOCX, TXT o imágenes"
                aria-label="Adjuntar archivos"
              >
                <Paperclip size={16} />
              </button>
              <span className="ml-1 hidden text-[11px] text-subtle sm:inline">PDF · DOCX · TXT · imágenes</span>
              <div className="ml-auto">
                {busy ? (
                  <button
                    onClick={() => abortRef.current?.abort()}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-hover text-fg hover:bg-active"
                    aria-label="Detener"
                  >
                    <Square size={12} fill="currentColor" />
                  </button>
                ) : (
                  <button
                    onClick={() => send()}
                    disabled={!providerInfo?.configured || uploading > 0 || (!input.trim() && files.length === 0)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white transition-all hover:bg-accent-hover disabled:opacity-30"
                    aria-label="Enviar"
                  >
                    <ArrowUp size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message: m, actionStatuses }: { message: UIMessage; actionStatuses: Record<string, ApprovalStatus> }) {
  const [showThinking, setShowThinking] = useState(false);
  if (m.role === "user") {
    return (
      <div className="flex flex-col items-end gap-2 animate-slide-up">
        {m.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2">
            {m.attachments.map((a) => (
              <a key={a.id} href={`/api/files/${a.id}`} className="hover:opacity-80">
                <AttachmentChip file={a} />
              </a>
            ))}
          </div>
        )}
        {m.content && (
          <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-active px-4 py-2.5 text-[15px] leading-relaxed">{m.content}</div>
        )}
      </div>
    );
  }
  const running = m.toolEvents.filter((t) => t.summary === "__running__");
  return (
    <div className="flex gap-3 animate-slide-up">
      <div className="mt-0.5 shrink-0">
        <Logo size={22} />
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        {m.thinking && (
          <div>
            <button onClick={() => setShowThinking((s) => !s)} className="flex items-center gap-1.5 text-xs text-subtle hover:text-muted">
              <Brain size={12} /> Razonamiento
              <ChevronDown size={12} className={cn("transition-transform", showThinking && "rotate-180")} />
            </button>
            {showThinking && (
              <p className="mt-2 whitespace-pre-wrap border-l-2 border-border pl-3 text-xs leading-relaxed text-subtle">{m.thinking}</p>
            )}
          </div>
        )}
        {m.toolEvents.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {m.toolEvents
              .filter((t) => t.status !== "pending_approval")
              .map((t, i) => (
                <span
                  key={i}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px]",
                    t.status === "error" ? "border-danger/25 bg-danger/5 text-danger" : "border-border bg-panel text-muted",
                  )}
                  title={t.summary && t.summary !== "__running__" ? t.summary : undefined}
                >
                  {t.summary === "__running__" ? <Loader2 size={11} className="animate-spin" /> : <Wrench size={11} />}
                  {t.label}
                </span>
              ))}
          </div>
        )}
        {m.toolEvents
          .filter((t) => t.status === "pending_approval" && t.actionId)
          .map((t) => (
            <ApprovalCard key={t.actionId} actionId={t.actionId!} summary={t.summary ?? t.label} initialStatus={actionStatuses[t.actionId!] ?? "pending"} />
          ))}
        {m.content ? (
          <Markdown>{m.content}</Markdown>
        ) : (
          m.streaming &&
          running.length === 0 && (
            <div className="flex items-center gap-1 py-2" aria-label="Pensando">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 rounded-full bg-muted animate-pulse-soft" style={{ animationDelay: `${i * 0.2}s` }} />
              ))}
            </div>
          )
        )}
        {m.notice && <p className="text-xs text-warning">{m.notice}</p>}
        {m.error && (
          <div className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger/5 px-3 py-2 text-sm text-danger">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {m.error}
          </div>
        )}
      </div>
    </div>
  );
}

function AttachmentChip({ file, onRemove }: { file: Pick<AttachmentRef, "name" | "mime_type" | "size_bytes">; onRemove?: () => void }) {
  const isImage = file.mime_type.startsWith("image/");
  return (
    <span className="inline-flex max-w-[240px] items-center gap-2 rounded-lg border border-border bg-panel px-2.5 py-1.5 text-xs">
      {isImage ? <ImageIcon size={13} className="shrink-0 text-accent" /> : <FileText size={13} className="shrink-0 text-accent" />}
      <span className="truncate">{file.name}</span>
      <span className="shrink-0 text-subtle">{formatBytes(file.size_bytes)}</span>
      {onRemove && (
        <button onClick={onRemove} className="shrink-0 text-subtle hover:text-fg" aria-label={`Quitar ${file.name}`}>
          <X size={12} />
        </button>
      )}
    </span>
  );
}

function ModelPicker({
  catalog,
  provider,
  model,
  onChange,
}: {
  catalog: ProviderCatalogClient[];
  provider: ProviderId;
  model: string;
  onChange: (p: ProviderId, m: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = catalog.find((c) => c.id === provider)?.models.find((m) => m.id === model);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex h-7 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs text-muted hover:bg-hover hover:text-fg"
      >
        {current?.label ?? model}
        <ChevronDown size={12} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-9 z-20 w-72 rounded-xl border border-border bg-elev p-1.5 shadow-[var(--shadow)] animate-fade-in">
            {catalog.map((c) => (
              <div key={c.id} className="py-1">
                <p className="flex items-center justify-between px-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-subtle">
                  {c.label}
                  {!c.configured && <span className="normal-case tracking-normal text-warning">requiere API key</span>}
                </p>
                {c.models.map((m) => (
                  <button
                    key={m.id}
                    disabled={!c.configured}
                    onClick={() => {
                      onChange(c.id, m.id);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full flex-col items-start rounded-lg px-2 py-1.5 text-left hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40",
                      provider === c.id && model === m.id && "bg-active",
                    )}
                  >
                    <span className="text-sm">{m.label}</span>
                    <span className="text-[11px] text-subtle">{m.description}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
