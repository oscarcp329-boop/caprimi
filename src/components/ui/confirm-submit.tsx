"use client";
import type { ReactNode } from "react";

/** Botón de envío que pide confirmación antes de ejecutar una acción destructiva. */
export function ConfirmSubmit({ message, children, className, label }: { message: string; children: ReactNode; className?: string; label?: string }) {
  return (
    <button
      type="submit"
      className={className}
      aria-label={label}
      title={label}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
