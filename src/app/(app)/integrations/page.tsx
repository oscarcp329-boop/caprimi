import type { Metadata } from "next";
import { IntegrationCard } from "@/components/integrations/integration-card";
import { ConfigNotice, PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { configStatus } from "@/lib/env";
import { GOOGLE_SCOPES, SPOTIFY_SCOPES } from "@/lib/integrations/config";
import type { Integration } from "@/lib/types";

export const metadata: Metadata = { title: "Integraciones" };

const ERRORS: Record<string, string> = {
  google_not_configured: "Google no está configurado: define GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET.",
  spotify_not_configured: "Spotify no está configurado: define SPOTIFY_CLIENT_ID y SPOTIFY_CLIENT_SECRET.",
  server_not_configured: "Faltan SUPABASE_SERVICE_ROLE_KEY o ENCRYPTION_KEY para guardar tokens de forma segura.",
  invalid_state: "La validación de seguridad (state) falló. Inténtalo de nuevo.",
  token_exchange_failed: "No se pudo completar la autorización con el proveedor.",
  access_denied: "Has cancelado la autorización.",
};

export default async function IntegrationsPage({ searchParams }: PageProps<"/integrations">) {
  const { supabase } = await requireUser();
  const sp = await searchParams;
  const { data } = await supabase.from("integrations").select("*");
  const integrations = (data ?? []) as Integration[];
  const cfg = configStatus();
  const serverReady = cfg.serviceRole && cfg.encryption;
  const google = integrations.find((i) => i.provider === "google");
  const spotify = integrations.find((i) => i.provider === "spotify");
  const error = typeof sp.error === "string" ? (ERRORS[sp.error] ?? sp.error) : null;

  return (
    <div>
      <PageHeader title="Integraciones" description="Conecta servicios con OAuth 2.0. Los tokens se cifran (AES-256-GCM) y nunca llegan al navegador." />
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        {sp.connected && <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">Integración conectada correctamente.</p>}
        {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        {!serverReady && (
          <ConfigNotice title="Requiere configuración del servidor">
            Define <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> y <code className="font-mono">ENCRYPTION_KEY</code> para almacenar tokens OAuth.
          </ConfigNotice>
        )}

        <IntegrationCard
          provider="google"
          name="Google"
          description="Calendar, Gmail y Drive. Capri podrá consultar tu agenda, buscar correos y leer documentos; enviar correos o crear eventos requiere tu aprobación."
          configured={cfg.google && serverReady}
          missingVars="GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET"
          integration={google}
          capabilities={[
            { label: "Google Calendar", detail: "Ver y crear eventos", scope: GOOGLE_SCOPES.calendar },
            { label: "Gmail · lectura", detail: "Buscar y leer correos", scope: GOOGLE_SCOPES.gmailRead },
            { label: "Gmail · envío", detail: "Enviar correos (con aprobación)", scope: GOOGLE_SCOPES.gmailSend },
            { label: "Google Drive", detail: "Buscar y leer archivos (sólo lectura)", scope: GOOGLE_SCOPES.drive },
          ]}
        />
        <IntegrationCard
          provider="spotify"
          name="Spotify"
          description="Consulta lo que suena, busca canciones y controla la reproducción (Premium; con aprobación)."
          configured={cfg.spotify && serverReady}
          missingVars="SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET"
          integration={spotify}
          capabilities={[
            { label: "Reproducción actual", detail: "Ver qué suena", scope: SPOTIFY_SCOPES.readPlayback },
            { label: "Control", detail: "Play, pausa, siguiente (con aprobación)", scope: SPOTIFY_SCOPES.modifyPlayback },
          ]}
        />

        <div className="rounded-xl border border-border bg-elev p-4">
          <h2 className="text-sm font-medium">Proveedores de IA</h2>
          <p className="mt-1 text-sm text-muted">Las API keys se configuran sólo en el servidor (variables de entorno) y nunca se exponen al navegador.</p>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <span className={cfg.anthropic ? "text-success" : "text-subtle"}>● Anthropic Claude {cfg.anthropic ? "configurado" : "— ANTHROPIC_API_KEY"}</span>
            <span className={cfg.openai ? "text-success" : "text-subtle"}>● OpenAI {cfg.openai ? "configurado" : "— OPENAI_API_KEY"}</span>
            <span className={cfg.gemini ? "text-success" : "text-subtle"}>● Google Gemini {cfg.gemini ? "configurado" : "— GEMINI_API_KEY"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
