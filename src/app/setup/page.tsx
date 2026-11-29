import { CheckCircle2, CircleDashed } from "lucide-react";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { configStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

const ITEMS = [
  { key: "supabase", label: "Supabase (URL y anon key)", vars: "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY", required: true },
  { key: "serviceRole", label: "Supabase service role", vars: "SUPABASE_SERVICE_ROLE_KEY", required: false },
  { key: "encryption", label: "Clave de cifrado de tokens", vars: "ENCRYPTION_KEY", required: false },
  { key: "anthropic", label: "Anthropic Claude", vars: "ANTHROPIC_API_KEY", required: false },
  { key: "openai", label: "OpenAI", vars: "OPENAI_API_KEY", required: false },
  { key: "gemini", label: "Google Gemini", vars: "GEMINI_API_KEY", required: false },
  { key: "google", label: "Google (Calendar, Gmail, Drive)", vars: "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET", required: false },
  { key: "spotify", label: "Spotify", vars: "SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET", required: false },
  { key: "cron", label: "Automatizaciones programadas", vars: "CRON_SECRET", required: false },
] as const;

export default function SetupPage() {
  const status = configStatus();
  if (status.supabase) redirect("/");
  return (
    <main className="mx-auto flex min-h-full max-w-xl flex-col justify-center px-4 py-16">
      <Logo size={36} />
      <h1 className="mt-5 text-xl font-semibold tracking-tight">Configura Capri</h1>
      <p className="mt-1 text-sm text-muted">
        Copia <code className="font-mono text-fg">.env.example</code> a <code className="font-mono text-fg">.env.local</code>, rellena las
        variables y reinicia el servidor. Supabase es obligatorio; el resto activa funcionalidades.
      </p>
      <ul className="mt-6 divide-y divide-border rounded-xl border border-border bg-elev">
        {ITEMS.map((i) => {
          const ok = status[i.key];
          return (
            <li key={i.key} className="flex items-start gap-3 px-4 py-3">
              {ok ? <CheckCircle2 size={18} className="mt-0.5 text-success" /> : <CircleDashed size={18} className="mt-0.5 text-subtle" />}
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {i.label} {i.required && <span className="text-xs text-warning">· obligatorio</span>}
                </p>
                <p className="truncate font-mono text-xs text-subtle">{i.vars}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
