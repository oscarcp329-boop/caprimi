import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt, encrypt } from "@/lib/crypto";
import type { IntegrationProvider } from "@/lib/types";
import { OAUTH_PROVIDERS, redirectUri } from "./config";

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}

export class IntegrationError extends Error {
  constructor(
    message: string,
    public readonly code: "not_connected" | "missing_scope" | "expired" | "api_error" | "not_configured",
  ) {
    super(message);
    this.name = "IntegrationError";
  }
}

async function tokenRequest(provider: IntegrationProvider, body: Record<string, string>): Promise<TokenResponse> {
  const cfg = OAUTH_PROVIDERS[provider];
  const clientId = cfg.clientId();
  const clientSecret = cfg.clientSecret();
  if (!clientId || !clientSecret) throw new IntegrationError(`${provider} no está configurado en el servidor`, "not_configured");

  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" };
  const params = new URLSearchParams(body);
  if (provider === "spotify") {
    headers.Authorization = "Basic " + Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  } else {
    params.set("client_id", clientId);
    params.set("client_secret", clientSecret);
  }
  const res = await fetch(cfg.tokenUrl, { method: "POST", headers, body: params, cache: "no-store" });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new IntegrationError(`Error de token OAuth (${res.status}): ${detail.slice(0, 200)}`, "api_error");
  }
  return (await res.json()) as TokenResponse;
}

export function exchangeCode(provider: IntegrationProvider, code: string) {
  return tokenRequest(provider, {
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(provider),
  });
}

/** Guarda (o reemplaza) la integración y sus tokens cifrados. */
export async function storeIntegration(opts: {
  userId: string;
  provider: IntegrationProvider;
  tokens: TokenResponse;
  accountLabel: string | null;
}) {
  const admin = createAdminClient();
  const scopes = (opts.tokens.scope ?? "").split(/[\s,]+/).filter(Boolean);
  const { data: integration, error } = await admin
    .from("integrations")
    .upsert(
      { user_id: opts.userId, provider: opts.provider, account_label: opts.accountLabel, scopes },
      { onConflict: "user_id,provider" },
    )
    .select("id")
    .single();
  if (error || !integration) throw new Error(error?.message ?? "No se pudo guardar la integración");

  const { data: existing } = await admin
    .from("integration_tokens")
    .select("refresh_token_enc")
    .eq("integration_id", integration.id)
    .maybeSingle();

  const { error: tokErr } = await admin.from("integration_tokens").upsert({
    integration_id: integration.id,
    access_token_enc: encrypt(opts.tokens.access_token),
    refresh_token_enc: opts.tokens.refresh_token ? encrypt(opts.tokens.refresh_token) : (existing?.refresh_token_enc ?? null),
    expires_at: opts.tokens.expires_in ? new Date(Date.now() + opts.tokens.expires_in * 1000).toISOString() : null,
    updated_at: new Date().toISOString(),
  });
  if (tokErr) throw new Error(tokErr.message);
}

export interface ActiveIntegration {
  id: string;
  scopes: string[];
  autoApprove: boolean;
  accessToken: string;
}

/** Devuelve un access token válido, refrescándolo si ha expirado. */
export async function getActiveIntegration(userId: string, provider: IntegrationProvider): Promise<ActiveIntegration> {
  const admin = createAdminClient();
  const { data: integ } = await admin
    .from("integrations")
    .select("id, scopes, auto_approve, integration_tokens(access_token_enc, refresh_token_enc, expires_at)")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();
  if (!integ) throw new IntegrationError(`La integración con ${provider} no está conectada. Conéctala en Integraciones.`, "not_connected");

  const tokRow = Array.isArray(integ.integration_tokens) ? integ.integration_tokens[0] : integ.integration_tokens;
  if (!tokRow) throw new IntegrationError("Tokens no encontrados; vuelve a conectar la integración.", "not_connected");

  const expiresAt = tokRow.expires_at ? new Date(tokRow.expires_at).getTime() : Infinity;
  let accessToken = decrypt(tokRow.access_token_enc);

  if (expiresAt - Date.now() < 60_000) {
    if (!tokRow.refresh_token_enc) throw new IntegrationError("La sesión ha expirado; vuelve a conectar la integración.", "expired");
    const refreshed = await tokenRequest(provider, {
      grant_type: "refresh_token",
      refresh_token: decrypt(tokRow.refresh_token_enc),
    });
    accessToken = refreshed.access_token;
    await admin
      .from("integration_tokens")
      .update({
        access_token_enc: encrypt(refreshed.access_token),
        ...(refreshed.refresh_token ? { refresh_token_enc: encrypt(refreshed.refresh_token) } : {}),
        expires_at: refreshed.expires_in ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("integration_id", integ.id);
  }
  return { id: integ.id, scopes: integ.scopes ?? [], autoApprove: integ.auto_approve, accessToken };
}

/** Revoca el token en el proveedor (si lo soporta) y borra la integración. */
export async function disconnectIntegration(userId: string, provider: IntegrationProvider) {
  const admin = createAdminClient();
  const cfg = OAUTH_PROVIDERS[provider];
  try {
    const active = await getActiveIntegration(userId, provider);
    if (cfg.revokeUrl) {
      await fetch(cfg.revokeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: active.accessToken }),
      });
    }
  } catch {
    // Si el token ya no es válido seguimos con el borrado local.
  }
  await admin.from("integrations").delete().eq("user_id", userId).eq("provider", provider);
}

/** fetch autenticado con manejo de errores homogéneo. */
export async function authedFetch<T>(accessToken: string, url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!res.ok) {
    if (res.status === 403) throw new IntegrationError(`Permiso denegado por la API (403). ${text.slice(0, 200)}`, "missing_scope");
    throw new IntegrationError(`Error de API (${res.status}): ${text.slice(0, 300)}`, "api_error");
  }
  return (text ? JSON.parse(text) : undefined) as T;
}
