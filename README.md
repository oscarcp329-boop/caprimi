# Capri — Asistente personal inteligente

Capri es una aplicación web de asistente personal con IA: chat con contexto por proyecto, gestión de proyectos y tareas, un *AI Workspace* para generar documentos, memoria persistente editable, automatizaciones programadas e integraciones OAuth reales (Google Calendar, Gmail, Drive y Spotify).

Stack: **Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Supabase (Postgres, Auth, Storage, RLS) · Anthropic Claude / OpenAI / Google Gemini · OAuth 2.0 · Vercel**.

---

## 1. Arquitectura

```
 Navegador (React 19, Client Components)
   │  ▲  NDJSON streaming (chat / workspace)
   ▼  │
 Next.js en Vercel ─────────────────────────────────────────────────────────
 │ proxy.ts ............ refresca la sesión de Supabase y protege rutas
 │ Server Components .... leen datos con la sesión del usuario (RLS)
 │ Server Actions ....... CRUD validado con Zod (proyectos, tareas, memoria…)
 │ Route Handlers /api .. chat, archivos, workspace, OAuth, aprobaciones, cron
 │
 │ lib/ai ─ agent.ts ──► providers/{anthropic,openai,gemini}.ts  (bucle de herramientas)
 │        ├ context.ts   (prompt de sistema: memoria + contexto del proyecto)
 │        └ tools/       (registro de herramientas + ejecutor con permisos)
 │ lib/integrations ─ OAuth, tokens cifrados AES-256-GCM, Google y Spotify
 │ lib/automations ── cálculo de horarios por zona horaria + ejecución
 └──────────────────────────────────────────────────────────────────────────
   │                         │                              │
   ▼                         ▼                              ▼
 Supabase (Postgres+RLS,   Anthropic/OpenAI/Gemini      Google / Spotify APIs
 Auth, Storage privado)    (sólo desde el servidor)     (tokens sólo en servidor)
```

**Principios**

- **Un único orquestador** (`runAgent`) para chat, Workspace y automatizaciones. Cada proveedor de IA implementa la misma interfaz (`AIProvider.run`), así añadir otro es un archivo nuevo.
- **Herramientas declarativas**: cada herramienta define su esquema Zod, si es de lectura o escritura, la integración y los *scopes* OAuth que necesita. Sólo se ofrecen a la IA las herramientas de integraciones conectadas con los permisos concedidos.
- **Permisos para acciones externas**: las acciones de escritura en servicios externos (enviar correo, crear evento, controlar Spotify) **no se ejecutan**: crean una `pending_action` que el usuario aprueba o rechaza en el chat o en el dashboard. Se puede activar la auto-aprobación por integración (desactivada por defecto).
- **Contexto por proyecto**: el prompt de sistema incluye la descripción del proyecto, tareas abiertas, documentos, archivos y la memoria global + la del proyecto.

## 2. Estructura de carpetas

```
src/
├─ proxy.ts                        # Auth gate (antes "middleware" en Next ≤15)
├─ app/
│  ├─ (auth)/login/                # Login / registro (Server Actions)
│  ├─ (app)/                       # Zona autenticada con sidebar
│  │  ├─ page.tsx                  # Dashboard con widgets personalizables
│  │  ├─ chat/ , chat/[id]/        # Chat con streaming, adjuntos y herramientas
│  │  ├─ projects/ , projects/[id] # Proyectos: tablero de tareas, docs, archivos, chats
│  │  ├─ workspace/ , workspace/[id]  # Editor de documentos + generación IA
│  │  ├─ memory/                   # Consultar / editar / borrar memoria
│  │  ├─ automations/              # Programación y ejecuciones
│  │  ├─ integrations/             # Conexión OAuth y permisos
│  │  └─ settings/                 # Perfil y modelo por defecto
│  ├─ api/
│  │  ├─ chat/                     # POST streaming NDJSON
│  │  ├─ files/register , files/[id]   # Registro/extracción, descarga firmada, borrado
│  │  ├─ workspace/generate/       # Generación de documentos (streaming)
│  │  ├─ actions/[id]/             # Aprobar / rechazar acciones externas
│  │  ├─ integrations/[provider]/{connect,callback}/  # OAuth 2.0
│  │  ├─ automations/[id]/run/     # Ejecutar ahora
│  │  └─ cron/automations/         # Vercel Cron (Bearer CRON_SECRET)
│  ├─ auth/{callback,signout}/
│  └─ setup/                       # Pantalla de configuración si falta Supabase
├─ components/                     # UI (ui/, chat/, projects/, workspace/, …)
└─ lib/
   ├─ env.ts                       # Variables de entorno (server-only) + estado de configuración
   ├─ crypto.ts                    # AES-256-GCM para tokens OAuth
   ├─ validation.ts                # Esquemas Zod de todas las entradas
   ├─ supabase/                    # Clientes server / browser / admin + sesión del proxy
   ├─ ai/                          # agent, context, catalog, providers/, tools/
   ├─ integrations/                # config OAuth, tokens, google.ts, spotify.ts
   ├─ automations/                 # schedule.ts (zonas horarias/DST), run.ts
   ├─ files/                       # extracción PDF/DOCX/TXT + validación por magic bytes
   └─ actions/                     # Server Actions
supabase/migrations/0001_init.sql  # Esquema, RLS, Storage, grants
supabase/migrations/0002_gemini_provider.sql  # Gemini como proveedor por defecto
vercel.json                        # Cron de automatizaciones (diario; horario con Vercel Pro)
```

## 3. Funcionalidades

| Módulo | Qué hace |
|---|---|
| **AI Chat** | Streaming, historial, conversaciones por proyecto, selector de modelo (Claude Opus/Sonnet/Haiku 5.5, Fable 5.2, OpenAI y Google Gemini), razonamiento resumido plegable, adjuntos PDF/DOCX/TXT/MD/CSV/imágenes (arrastrar, pegar o seleccionar). Los PDF se envían nativamente a Claude y Gemini; para OpenAI se usa el texto extraído. |
| **Herramientas de la IA** | Consultar/crear/actualizar tareas, listar proyectos, guardar memoria, crear documentos, leer archivos y documentos; Calendar (ver/crear), Gmail (buscar/enviar), Drive (buscar/leer), Spotify (ver/buscar/controlar). |
| **Proyectos** | Crear/editar/eliminar, estado y color, tablero de tareas (por hacer / en curso / hecha) con prioridades y fechas, métricas (progreso, vencidas), notas y documentos, archivos y conversaciones del proyecto. |
| **AI Workspace** | Editor Markdown con autoguardado y vista previa; acciones IA: redactar, resumir, generar tablas, analizar, plan de trabajo, ideas, informe, mejorar texto; usa documentos y archivos como fuentes; exportar `.md`. |
| **Memoria** | Preferencias, datos, contexto y objetivos, globales o por proyecto. La IA puede guardar recuerdos (marcados como "IA"); el usuario puede buscar, editar, borrar o vaciar todo. |
| **Automatizaciones** | Instrucciones programadas (cada hora / diaria / semanal, respetando zona horaria y cambios de horario), "Ejecutar ahora", historial de ejecuciones, resultado guardado como documento. Las acciones externas quedan pendientes de aprobación. |
| **Integraciones** | OAuth 2.0 real con `state` anti-CSRF, consentimiento granular (se respetan los scopes concedidos), refresco automático de tokens, revocación al desconectar. |
| **Dashboard** | Widgets: aprobaciones pendientes, próximas entregas, estado de proyectos, agenda de Google Calendar, conversaciones, automatizaciones, memoria y Spotify. Mostrar/ocultar y reordenar; se guarda por usuario. |

Cuando falta una clave o integración, la interfaz lo indica explícitamente ("Requiere configurar …") en lugar de simular la funcionalidad.

## 4. Seguridad

- **Claves sólo en el servidor**: `lib/env.ts`, proveedores de IA, tokens y service role usan `import "server-only"`. El navegador sólo recibe la URL y la *anon key* de Supabase.
- **RLS en todas las tablas**: cada fila tiene `user_id` y políticas `user_id = auth.uid()`. Los tokens OAuth viven en `integration_tokens`, **sin políticas** (inaccesible para clientes); `automation_runs` es de sólo lectura para el usuario.
- **Tokens cifrados** con AES-256-GCM (`ENCRYPTION_KEY`).
- **Validación**: todas las entradas pasan por Zod (Server Actions, Route Handlers y argumentos de herramientas de la IA).
- **Archivos**: bucket privado; cada usuario sólo accede a `/{user_id}/…`; el servidor verifica tipo por *magic bytes* y tamaño (20 MB) y las descargas usan URLs firmadas de 60 s.
- **Acciones externas**: aprobación explícita, transición atómica `pending → approved` (sin dobles ejecuciones).
- **Cron**: `/api/cron/automations` exige `Authorization: Bearer $CRON_SECRET` (comparación en tiempo constante).
- **Markdown** renderizado sin HTML crudo (sin XSS).

Verificado localmente con pruebas: aislamiento entre usuarios (lectura, escritura, inserción suplantando `user_id`, storage), tabla de tokens inaccesible, rechazo de archivos falsificados, `state` OAuth falsificado, endpoints sin sesión (401), cron sin secreto (401) y doble aprobación (409).

## 5. Puesta en marcha

### Requisitos
Node.js 20+ y un proyecto de Supabase (o Docker para Supabase local).

### Pasos
```bash
npm install
cp .env.example .env.local        # rellena las variables
```

**Base de datos** — elige una opción:
- Supabase cloud: ejecuta en orden los archivos de `supabase/migrations/` en el *SQL Editor* (o `npx supabase link` + `npx supabase db push`).
- Local con Docker: `npm run db:start` aplica la migración y muestra URL y claves.

En Supabase → *Authentication → URL Configuration* añade `http://localhost:3000/auth/callback` (y tu dominio de producción) a las *Redirect URLs*.

```bash
npm run dev                       # http://localhost:3000
```

### Variables de entorno

| Variable | Obligatoria | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sí | Auth y datos con RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Para integraciones y automatizaciones | Tokens OAuth, cron |
| `ENCRYPTION_KEY` | Para integraciones | `openssl rand -base64 48` |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` | Al menos una | Chat, Workspace, automatizaciones |
| `OPENAI_MODELS` | No | Lista de modelos OpenAI (por defecto `gpt-5`) |
| `GEMINI_MODELS` | No | Lista de modelos Gemini (por defecto `gemini-2.5-flash,gemini-2.5-pro`). Clave gratuita en https://aistudio.google.com/apikey |
| `ANTHROPIC_BASE_URL` | No | Gateway/proxy compatible con la API de Anthropic |
| `NEXT_PUBLIC_APP_URL` | Sí en producción | Construye las redirect URI de OAuth |
| `CRON_SECRET` | Para automatizaciones programadas | Protege el endpoint de cron |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | No | Calendar, Gmail, Drive |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | No | Spotify |

### Google (Calendar, Gmail, Drive)
1. Google Cloud Console → crea un proyecto y habilita **Google Calendar API**, **Gmail API** y **Google Drive API**.
2. *Pantalla de consentimiento OAuth*: añade los scopes `calendar.events`, `gmail.readonly`, `gmail.send`, `drive.readonly` (y tu email como usuario de prueba mientras esté en modo *Testing*).
3. *Credenciales → ID de cliente OAuth → Aplicación web*, redirect URI: `{NEXT_PUBLIC_APP_URL}/api/integrations/google/callback`.
4. Nota: `gmail.readonly` y `drive.readonly` son scopes restringidos/sensibles; para uso público Google exige verificación de la app.

### Spotify
Spotify Developer Dashboard → crea una app, redirect URI `{NEXT_PUBLIC_APP_URL}/api/integrations/spotify/callback`. El control de reproducción requiere Spotify Premium.

### Despliegue en Vercel
1. Importa el repositorio en Vercel y añade las variables de entorno (con `NEXT_PUBLIC_APP_URL` = tu dominio).
2. `vercel.json` registra un cron diario (07:00 UTC) para `/api/cron/automations`, compatible con el plan Hobby (Vercel envía `CRON_SECRET` automáticamente). Con un plan Pro cambia el `schedule` a `0 * * * *` para que las automatizaciones horarias se ejecuten cada hora.
3. Actualiza las redirect URIs de Supabase, Google y Spotify con el dominio de producción.

## 6. Scripts

| Script | Descripción |
|---|---|
| `npm run dev` / `build` / `start` | Desarrollo / compilación / producción |
| `npm run lint` / `typecheck` | ESLint / TypeScript |
| `npm run db:start` | Supabase local (Docker) con la migración aplicada |
| `npm run db:reset` | Reaplica migraciones en local |

## 7. Plan de desarrollo

**Fase 1 — v1 funcional (este repositorio)**
1. Arquitectura, esquema de datos con RLS y Storage. ✅
2. Auth (email + contraseña, confirmación por email) y protección de rutas. ✅
3. Capa de IA multi-proveedor con streaming y bucle de herramientas. ✅
4. Chat con historial, proyectos, adjuntos y análisis de documentos. ✅
5. Proyectos, tareas, notas y archivos. ✅
6. AI Workspace. ✅
7. Memoria persistente con controles. ✅
8. Integraciones OAuth (Google, Spotify) con aprobación de acciones. ✅
9. Automatizaciones con Vercel Cron. ✅
10. Dashboard personalizable, dark/light, responsive. ✅

**Fase 2 — siguientes pasos sugeridos**
- Búsqueda semántica (pgvector) sobre archivos y conversaciones largas.
- Edición colaborativa / compartir proyectos entre usuarios.
- Exportar documentos a PDF/DOCX y subirlos a Google Drive.
- Notificaciones (email/push) al terminar automatizaciones o al haber aprobaciones pendientes.
- Límites de uso y medición de coste por usuario.
- Tests automatizados en CI (Playwright E2E + unitarios).
