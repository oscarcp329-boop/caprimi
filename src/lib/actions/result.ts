export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

export function fail(error: unknown): { ok: false; error: string } {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (error as { issues: { message: string }[] }).issues;
    return { ok: false, error: issues[0]?.message ?? "Datos inválidos" };
  }
  return { ok: false, error: error instanceof Error ? error.message : "Error inesperado" };
}
