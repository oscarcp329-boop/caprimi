import "server-only";
import { env } from "@/lib/env";
import type { IntegrationProvider } from "@/lib/types";

export interface OAuthProviderConfig {
  id: IntegrationProvider;
  authorizeUrl: string;
  tokenUrl: string;
  revokeUrl?: string;
  scopes: string[];
  clientId: () => string | undefined;
  clientSecret: () => string | undefined;
  extraAuthParams?: Record<string, string>;
}

export const GOOGLE_SCOPES = {
  calendar: "https://www.googleapis.com/auth/calendar.events",
  gmailRead: "https://www.googleapis.com/auth/gmail.readonly",
  gmailSend: "https://www.googleapis.com/auth/gmail.send",
  drive: "https://www.googleapis.com/auth/drive.readonly",
} as const;

export const SPOTIFY_SCOPES = {
  readPlayback: "user-read-playback-state",
  currentlyPlaying: "user-read-currently-playing",
  modifyPlayback: "user-modify-playback-state",
} as const;

export const OAUTH_PROVIDERS: Record<IntegrationProvider, OAuthProviderConfig> = {
  google: {
    id: "google",
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    revokeUrl: "https://oauth2.googleapis.com/revoke",
    scopes: ["openid", "email", ...Object.values(GOOGLE_SCOPES)],
    clientId: env.googleClientId,
    clientSecret: env.googleClientSecret,
    // offline + consent => recibimos refresh_token; include_granted_scopes => consentimiento granular
    extraAuthParams: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" },
  },
  spotify: {
    id: "spotify",
    authorizeUrl: "https://accounts.spotify.com/authorize",
    tokenUrl: "https://accounts.spotify.com/api/token",
    scopes: Object.values(SPOTIFY_SCOPES),
    clientId: env.spotifyClientId,
    clientSecret: env.spotifyClientSecret,
  },
};

export function redirectUri(provider: IntegrationProvider) {
  return `${env.appUrl()}/api/integrations/${provider}/callback`;
}

export function isIntegrationProvider(v: string): v is IntegrationProvider {
  return v === "google" || v === "spotify";
}
