import { timingSafeEqual } from "node:crypto";
import { executeAutomation } from "@/lib/automations/run";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Automation } from "@/lib/types";

export const maxDuration = 300;

/** Invocado por Vercel Cron (ver vercel.json). Requiere `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request) {
  const secret = env.cronSecret();
  const auth = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || auth.length !== expected.length || !timingSafeEqual(Buffer.from(auth), Buffer.from(expected))) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: due, error } = await admin
    .from("automations")
    .select("*")
    .eq("enabled", true)
    .lte("next_run_at", new Date().toISOString())
    .order("next_run_at")
    .limit(10);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const results = [];
  for (const a of (due ?? []) as Automation[]) {
    results.push({ id: a.id, ...(await executeAutomation(admin, a)) });
  }
  return Response.json({ processed: results.length, results });
}
