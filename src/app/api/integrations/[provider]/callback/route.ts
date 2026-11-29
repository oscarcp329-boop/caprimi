import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getUserOrNull } from "@/lib/auth";
import { isIntegrationProvider } from "@/lib/integrations/config";
import { googleAccountEmail } from "@/lib/integrations/google";
import { spotifyProfileName } from "@/lib/integrations/spotify";
import { exchangeCode, storeIntegration } from "@/lib/integrations/tokens";

export async function GET(request: Request, ctx: RouteContext<"/api/integrations/[provider]/callback">) {
  const { provider } = await ctx.params;
  const url = new URL(request.url);
  const back = (q: string) => NextResponse.redirect(new URL(`/integrations?${q}`, request.url));
  if (!isIntegrationProvider(provider)) return back("error=unknown_provider");

  const session = await getUserOrNull();
  if (!session) return NextResponse.redirect(new URL("/login", request.url));

  const jar = await cookies();
  const cookieName = `oauth_state_${provider}`;
  const stored = jar.get(cookieName)?.value ?? "";
  jar.delete({ name: cookieName, path: "/api/integrations" });

  if (url.searchParams.get("error")) return back(`error=${encodeURIComponent(url.searchParams.get("error")!)}`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  const [expectedState, expectedUser] = stored.split(".");
  const valid =
    Boolean(code && expectedState && state.length === expectedState.length) &&
    timingSafeEqual(Buffer.from(state), Buffer.from(expectedState ?? "")) &&
    expectedUser === session.user.id;
  if (!valid) return back("error=invalid_state");

  try {
    const tokens = await exchangeCode(provider, code!);
    const label = provider === "google" ? await googleAccountEmail(tokens.access_token) : await spotifyProfileName(tokens.access_token);
    await storeIntegration({ userId: session.user.id, provider, tokens, accountLabel: label });
    return back(`connected=${provider}`);
  } catch (err) {
    console.error("OAuth callback", err);
    return back("error=token_exchange_failed");
  }
}
