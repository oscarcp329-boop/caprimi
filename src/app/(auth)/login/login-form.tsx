"use client";
import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Spinner } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export function LoginForm({ next, authError }: { next: string; authError: boolean }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "in" ? signIn : signUp, undefined);

  return (
    <div className="rounded-2xl border border-border bg-elev p-6 shadow-[var(--shadow)]">
      <div className="mb-5 grid grid-cols-2 rounded-lg bg-panel p-1 text-sm">
        {(["in", "up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={cn("rounded-md py-1.5 font-medium transition-colors", mode === m ? "bg-active text-fg" : "text-muted hover:text-fg")}
          >
            {m === "in" ? "Iniciar sesión" : "Crear cuenta"}
          </button>
        ))}
      </div>
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required placeholder="tu@email.com" />
        </div>
        <div>
          <Label htmlFor="password">Contraseña</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            required
            minLength={8}
            placeholder="Mínimo 8 caracteres"
          />
        </div>
        {(state?.error || authError) && (
          <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{state?.error ?? "No se pudo validar el enlace."}</p>
        )}
        {state?.message && <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">{state.message}</p>}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending && <Spinner className="h-3.5 w-3.5" />}
          {mode === "in" ? "Entrar" : "Crear cuenta"}
        </Button>
      </form>
    </div>
  );
}
