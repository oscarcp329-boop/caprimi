import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getCatalog, resolveModel } from "@/lib/ai/catalog";
import type { ProviderId } from "@/lib/types";

/** Proveedor/modelo por defecto del usuario, ajustado a lo que está configurado en el servidor. */
export async function getChatDefaults(db: SupabaseClient, userId: string) {
  const catalog = getCatalog();
  const { data: profile } = await db.from("profiles").select("default_provider, default_model").eq("id", userId).single();
  let provider = (profile?.default_provider ?? "anthropic") as ProviderId;
  if (!catalog.find((c) => c.id === provider)?.configured) {
    provider = catalog.find((c) => c.configured)?.id ?? provider;
  }
  const model = resolveModel(provider, provider === profile?.default_provider ? profile?.default_model : null);
  return { catalog, provider, model };
}
