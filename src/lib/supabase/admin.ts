import "server-only";
import { createClient } from "@supabase/supabase-js";
import { requireEnv } from "@/lib/env";

/**
 * Cliente con service role: SALTA RLS. Úsalo sólo en el servidor y siempre
 * filtrando explícitamente por user_id (tokens OAuth, cron de automatizaciones).
 */
export function createAdminClient() {
  return createClient(requireEnv("supabaseUrl"), requireEnv("supabaseServiceRoleKey"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
