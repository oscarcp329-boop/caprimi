"use client";
import { useState, useTransition } from "react";
import type { ProviderCatalogClient } from "@/components/chat/types";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { saveSettings } from "@/lib/actions/settings";
import type { ProviderId } from "@/lib/types";

export function SettingsForm({
  email,
  initial,
  catalog,
}: {
  email: string;
  initial: { display_name: string; default_provider: ProviderId; default_model: string };
  catalog: ProviderCatalogClient[];
}) {
  const [name, setName] = useState(initial.display_name);
  const [provider, setProvider] = useState<ProviderId>(initial.default_provider);
  const [model, setModel] = useState(initial.default_model || catalog.find((c) => c.id === initial.default_provider)?.models[0]?.id || "");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const models = catalog.find((c) => c.id === provider)?.models ?? [];

  return (
    <form
      className="space-y-5 rounded-xl border border-border bg-elev p-5"
      action={() =>
        start(async () => {
          const r = await saveSettings({ display_name: name || null, default_provider: provider, default_model: model || null });
          setMsg(r.ok ? "Ajustes guardados." : r.error);
        })
      }
    >
      <div>
        <Label>Email</Label>
        <Input value={email} disabled />
      </div>
      <div>
        <Label htmlFor="name">Nombre</Label>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Proveedor de IA por defecto</Label>
          <Select
            value={provider}
            onChange={(e) => {
              const p = e.target.value as ProviderId;
              setProvider(p);
              setModel(catalog.find((c) => c.id === p)?.models[0]?.id ?? "");
            }}
          >
            {catalog.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
                {c.configured ? "" : " (requiere API key)"}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Modelo por defecto</Label>
          <Select value={model} onChange={(e) => setModel(e.target.value)}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <p className="text-xs text-subtle">Se usa en nuevas conversaciones, el Workspace y las automatizaciones.</p>
      <div className="flex items-center justify-end gap-3">
        {msg && <span className="text-sm text-muted">{msg}</span>}
        <Button type="submit" disabled={pending}>
          Guardar
        </Button>
      </div>
    </form>
  );
}
