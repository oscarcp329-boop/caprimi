import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserOrNull } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { configStatus } from "@/lib/env";
import { OAUTH_PROVIDERS, isIntegrationProvider, redirectUri } from "@/lib/integrations/config";

/** Inicia el flujo OAuth 2.0 (Authorization Code) con protección CSRF por `state`. */
export async function GET(request: Request, ctx: RouteContext<"/api/integrations/[provider]/connect">) {
  const session = await getUserOrNull();
  if (!session) return NextResponse.redirect(new URL("/login", request.url));
  const { provider } = await ctx.params;
  if (!isIntegrationProvider(provider)) return Response.json({ error: "Proveedor desconocido" }, { status: 404 });

  const cfg = configStatus();
  const back = (error: string) => NextResponse.redirect(new URL(`/integrations?error=${encodeURIComponent(error)}`, request.url));
  if (!cfg[provider]) return back(`${provider}_not_configured`);
  if (!cfg.serviceRole || !cfg.encryption) return back("server_not_configured");

  const p = OAUTH_PROVIDERS[provider];
  const state = randomToken();
  (await cookies()).set(`oauth_state_${provider}`, `${state}.${session.user.id}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/integrations",
    maxAge: 600,
  });

  const url = new URL(p.authorizeUrl);
  url.searchParams.set("client_id", p.clientId()!);
  url.searchParams.set("redirect_uri", redirectUri(provider));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", p.scopes.join(" "));
  url.searchParams.set("state", state);
  for (const [k, v] of Object.entries(p.extraAuthParams ?? {})) url.searchParams.set(k, v);
  return NextResponse.redirect(url);
}
