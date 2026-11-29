"use client";
import { Check, ShieldAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";

export type ApprovalStatus = "pending" | "approved" | "rejected" | "executed" | "failed";

export function ApprovalCard({ actionId, summary, initialStatus = "pending" }: { actionId: string; summary: string; initialStatus?: ApprovalStatus }) {
  const router = useRouter();
  const [status, setStatus] = useState<ApprovalStatus>(initialStatus);
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "approve" | "reject") {
    setBusy(decision);
    setError(null);
    try {
      const res = await fetch(`/api/actions/${actionId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json();
      if (!res.ok && json.status !== "failed") throw new Error(json.error ?? "Error");
      setStatus(json.status);
      if (json.status === "failed") {
        // Mantener la tarjeta visible con el motivo del fallo.
        setError(json.error);
      } else {
        setTimeout(() => router.refresh(), 1500);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-xl border border-warning/25 bg-warning/5 p-3 animate-fade-in">
      <div className="flex items-start gap-2.5">
        <ShieldAlert size={16} className="mt-0.5 shrink-0 text-warning" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-warning">Acción externa</p>
          <p className="mt-0.5 text-sm">{summary}</p>
          {error && <p className="mt-1 text-xs text-danger">{error}</p>}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 pl-6">
        {status === "pending" ? (
          <>
            <Button size="sm" onClick={() => decide("approve")} disabled={!!busy}>
              {busy === "approve" ? <Spinner className="h-3 w-3" /> : <Check size={13} />} Aprobar y ejecutar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => decide("reject")} disabled={!!busy}>
              {busy === "reject" ? <Spinner className="h-3 w-3" /> : <X size={13} />} Rechazar
            </Button>
          </>
        ) : (
          <span className="text-xs text-muted">
            {{ executed: "✅ Ejecutada", approved: "Aprobada", rejected: "Rechazada", failed: "❌ Falló", pending: "" }[status]}
          </span>
        )}
      </div>
    </div>
  );
}
