"use client";
import { CheckCircle2, CircleSlash, ExternalLink } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { disconnect, setAutoApprove } from "@/lib/actions/settings";
import type { Integration } from "@/lib/types";
import { cn, formatRelative } from "@/lib/utils";

interface Props {
  provider: "google" | "spotify";
  name: string;
  description: string;
  configured: boolean;
  missingVars: string;
  integration?: Integration;
  capabilities: { label: string; detail: string; scope: string }[];
}

export function IntegrationCard({ provider, name, description, configured, missingVars, integration, capabilities }: Props) {
  const [pending, start] = useTransition();
  const [auto, setAuto] = useState(integration?.auto_approve ?? false);

  return (
    <div className="rounded-xl border border-border bg-elev">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-medium">{name}</h2>
            {integration ? <Badge tone="success">Conectado</Badge> : configured ? <Badge>No conectado</Badge> : <Badge tone="warning">Requiere configuración</Badge>}
          </div>
          <p className="mt-1 text-sm text-muted">{description}</p>
          {integration?.account_label && (
            <p className="mt-1 text-xs text-subtle">
              Cuenta: {integration.account_label} · conectado {formatRelative(integration.created_at)}
            </p>
          )}
          {!configured && <p className="mt-1 font-mono text-xs text-subtle">{missingVars}</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          {integration ? (
            <>
              <a href={`/api/integrations/${provider}/connect`}>
                <Button variant="outline" size="sm">
                  Reautorizar
                </Button>
              </a>
              <Button
                variant="danger"
                size="sm"
                disabled={pending}
                onClick={() => confirm(`¿Desconectar ${name}? Se revocará el acceso.`) && start(async () => void (await disconnect(provider)))}
              >
                Desconectar
              </Button>
            </>
          ) : (
            <a href={configured ? `/api/integrations/${provider}/connect` : undefined} aria-disabled={!configured}>
              <Button size="sm" disabled={!configured}>
                <ExternalLink size={13} /> Conectar con {name}
              </Button>
            </a>
          )}
        </div>
      </div>
      <ul className="grid gap-px border-t border-border bg-border sm:grid-cols-2">
        {capabilities.map((c) => {
          const granted = integration?.scopes.includes(c.scope);
          return (
            <li key={c.scope} className="flex items-start gap-2.5 bg-elev px-4 py-3">
              {integration ? (
                granted ? <CheckCircle2 size={14} className="mt-0.5 text-success" /> : <CircleSlash size={14} className="mt-0.5 text-subtle" />
              ) : (
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-subtle" />
              )}
              <div>
                <p className={cn("text-sm", integration && !granted && "text-subtle")}>{c.label}</p>
                <p className="text-xs text-subtle">{integration && !granted ? "Permiso no concedido" : c.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {integration && (
        <label className="flex items-center gap-2.5 border-t border-border px-4 py-3 text-sm">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              setAuto(e.target.checked);
              start(async () => void (await setAutoApprove(integration.id, e.target.checked)));
            }}
            className="accent-[var(--accent)]"
          />
          <span>
            Ejecutar acciones sin pedir aprobación
            <span className="block text-xs text-subtle">Recomendado desactivado: por defecto cada envío o modificación requiere tu confirmación.</span>
          </span>
        </label>
      )}
    </div>
  );
}
