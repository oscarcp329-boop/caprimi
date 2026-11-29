import "server-only";

/**
 * Acceso centralizado a variables de entorno del servidor.
 * Nada de este módulo se envía al navegador (`server-only`).
 * Las funciones devuelven `undefined` cuando falta una variable para que la UI
 * pueda mostrar "requiere configuración" en lugar de fallar.
 */
function read(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim().length > 0 ? v.trim() : undefined;
}

export const env = {
  supabaseUrl: () => read("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => read("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  supabaseServiceRoleKey: () => read("SUPABASE_SERVICE_ROLE_KEY"),
  appUrl: () => read("NEXT_PUBLIC_APP_URL") ?? "http://localhost:3000",
  anthropicKey: () => read("ANTHROPIC_API_KEY"),
  anthropicBaseUrl: () => read("ANTHROPIC_BASE_URL"),
  openaiKey: () => read("OPENAI_API_KEY"),
  openaiModels: () => read("OPENAI_MODELS"),
  geminiKey: () => read("GEMINI_API_KEY"),
  geminiModels: () => read("GEMINI_MODELS"),
  geminiBaseUrl: () => read("GEMINI_BASE_URL"),
  encryptionKey: () => read("ENCRYPTION_KEY"),
  cronSecret: () => read("CRON_SECRET"),
  googleClientId: () => read("GOOGLE_CLIENT_ID"),
  googleClientSecret: () => read("GOOGLE_CLIENT_SECRET"),
  spotifyClientId: () => read("SPOTIFY_CLIENT_ID"),
  spotifyClientSecret: () => read("SPOTIFY_CLIENT_SECRET"),
};

export function requireEnv(name: keyof typeof env): string {
  const v = env[name]();
  if (!v) throw new ConfigError(name);
  return v;
}

export class ConfigError extends Error {
  constructor(public readonly variable: string) {
    super(`Falta configurar la variable de entorno para "${variable}".`);
    this.name = "ConfigError";
  }
}

/** Estado de configuración que se puede enviar al cliente (sólo booleanos). */
export function configStatus() {
  return {
    supabase: Boolean(env.supabaseUrl() && env.supabaseAnonKey()),
    serviceRole: Boolean(env.supabaseServiceRoleKey()),
    anthropic: Boolean(env.anthropicKey()),
    openai: Boolean(env.openaiKey()),
    gemini: Boolean(env.geminiKey()),
    encryption: Boolean(env.encryptionKey()),
    cron: Boolean(env.cronSecret()),
    google: Boolean(env.googleClientId() && env.googleClientSecret()),
    spotify: Boolean(env.spotifyClientId() && env.spotifyClientSecret()),
  };
}
export type ConfigStatus = ReturnType<typeof configStatus>;
