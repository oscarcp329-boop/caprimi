"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
      <h1 className="text-lg font-semibold">Algo ha fallado</h1>
      <p className="mt-1 max-w-md text-sm text-muted">{error.message.includes("variable de entorno") ? error.message : "Se produjo un error al cargar esta sección."}</p>
      <Button className="mt-4" onClick={reset}>
        Reintentar
      </Button>
    </div>
  );
}
