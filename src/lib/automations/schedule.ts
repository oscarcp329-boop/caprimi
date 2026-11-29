import type { Frequency } from "@/lib/types";

/** Desplazamiento (minutos) de una zona IANA respecto a UTC en un instante dado. */
function tzOffsetMinutes(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return (asUtc - date.getTime()) / 60000;
}

/** Calcula la próxima ejecución después de `from` (en UTC) respetando la zona horaria del usuario. */
export function computeNextRun(
  a: { frequency: Frequency; run_hour: number; run_weekday: number; timezone: string },
  from = new Date(),
): Date {
  if (a.frequency === "hourly") {
    const next = new Date(from);
    next.setUTCMinutes(0, 0, 0);
    next.setUTCHours(next.getUTCHours() + 1);
    return next;
  }
  const tz = safeTz(a.timezone);
  // Fecha local actual en la zona del usuario
  const offset = tzOffsetMinutes(from, tz);
  const local = new Date(from.getTime() + offset * 60000);
  for (let addDays = 0; addDays <= 8; addDays++) {
    const candLocal = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + addDays, a.run_hour, 0, 0));
    if (a.frequency === "weekly" && candLocal.getUTCDay() !== a.run_weekday) continue;
    const candUtc = new Date(candLocal.getTime() - tzOffsetMinutes(candLocal, tz) * 60000);
    if (candUtc.getTime() > from.getTime()) return candUtc;
  }
  return new Date(from.getTime() + 24 * 3600 * 1000);
}

export function safeTz(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  hourly: "Cada hora",
  daily: "Diaria",
  weekly: "Semanal",
};

export const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
