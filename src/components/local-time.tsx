"use client";
import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** Formatea fechas en la zona horaria del navegador (el servidor suele estar en UTC). */
export function LocalTime({ value, options, fallback = "" }: { value: string; options?: Intl.DateTimeFormatOptions; fallback?: string }) {
  const text = useSyncExternalStore(
    noop,
    () => new Date(value).toLocaleString("es-ES", options),
    () => fallback,
  );
  return <time dateTime={value}>{text}</time>;
}

/** Saludo según la hora local del usuario. */
export function Greeting({ name }: { name?: string | null }) {
  const greeting = useSyncExternalStore(
    noop,
    () => {
      const h = new Date().getHours();
      return h < 13 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches";
    },
    () => "Hola",
  );
  const date = useSyncExternalStore(
    noop,
    () => new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }),
    () => " ",
  );
  return (
    <div>
      <p className="text-sm text-subtle">{date}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">
        {greeting}
        {name ? `, ${name}` : ""}
      </h1>
    </div>
  );
}
