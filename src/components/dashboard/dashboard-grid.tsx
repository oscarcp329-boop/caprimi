"use client";
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, LayoutGrid } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { saveDashboardWidgets } from "@/lib/actions/settings";
import { cn } from "@/lib/utils";

export const WIDGET_META: Record<string, { title: string; wide?: boolean }> = {
  approvals: { title: "Aprobaciones pendientes", wide: true },
  tasks: { title: "Próximas entregas" },
  projects: { title: "Estado de proyectos" },
  calendar: { title: "Agenda · Google Calendar" },
  conversations: { title: "Conversaciones recientes" },
  automations: { title: "Automatizaciones" },
  memory: { title: "Memoria" },
  spotify: { title: "Spotify" },
};

export function DashboardGrid({ enabled, widgets, heading }: { enabled: string[]; widgets: Record<string, ReactNode>; heading?: ReactNode }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [order, setOrder] = useState<string[]>(enabled);
  const [pending, start] = useTransition();
  const all = Object.keys(WIDGET_META);
  const hidden = all.filter((k) => !order.includes(k));

  const move = (k: string, dir: -1 | 1) =>
    setOrder((o) => {
      const i = o.indexOf(k);
      const j = i + dir;
      if (j < 0 || j >= o.length) return o;
      const c = [...o];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });

  const save = () =>
    start(async () => {
      await saveDashboardWidgets(order);
      setEditing(false);
      router.refresh();
    });

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">{heading}</div>
        <div className="flex items-center gap-2">
        {editing ? (
          <>
            <Button variant="ghost" size="sm" onClick={() => (setOrder(enabled), setEditing(false))}>
              Cancelar
            </Button>
            <Button size="sm" onClick={save} disabled={pending}>
              <Check size={13} /> Guardar diseño
            </Button>
          </>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            <LayoutGrid size={13} /> Personalizar
          </Button>
        )}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {order.map((k) => (
          <section
            key={k}
            className={cn(
              "flex min-h-[180px] flex-col rounded-xl border border-border bg-elev animate-slide-up",
              WIDGET_META[k]?.wide && "lg:col-span-2",
              editing && "ring-1 ring-accent/30",
            )}
          >
            <header className="flex h-11 items-center justify-between border-b border-border px-4">
              <h2 className="text-[13px] font-medium">{WIDGET_META[k]?.title ?? k}</h2>
              {editing && (
                <div className="flex items-center gap-0.5">
                  <IconBtn onClick={() => move(k, -1)} label="Subir">
                    <ArrowUp size={13} />
                  </IconBtn>
                  <IconBtn onClick={() => move(k, 1)} label="Bajar">
                    <ArrowDown size={13} />
                  </IconBtn>
                  <IconBtn onClick={() => setOrder((o) => o.filter((x) => x !== k))} label="Ocultar">
                    <EyeOff size={13} />
                  </IconBtn>
                </div>
              )}
            </header>
            <div className="flex-1 p-4">
              {widgets[k] ?? <p className="text-sm text-subtle">Guarda el diseño para cargar este widget.</p>}
            </div>
          </section>
        ))}
      </div>
      {editing && hidden.length > 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-border p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-subtle">Widgets ocultos</p>
          <div className="flex flex-wrap gap-2">
            {hidden.map((k) => (
              <Button key={k} variant="secondary" size="sm" onClick={() => setOrder((o) => [...o, k])}>
                <Eye size={13} /> {WIDGET_META[k].title}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function IconBtn({ children, onClick, label }: { children: ReactNode; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="rounded p-1 text-muted hover:bg-hover hover:text-fg" aria-label={label} title={label}>
      {children}
    </button>
  );
}
