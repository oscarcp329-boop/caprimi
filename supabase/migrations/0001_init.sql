-- Capri — esquema inicial
-- Ejecuta este archivo en el SQL Editor de Supabase o con `supabase db push`.
-- Todas las tablas tienen Row Level Security: cada usuario sólo ve sus filas.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Perfiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  default_provider text not null default 'anthropic' check (default_provider in ('anthropic', 'openai')),
  default_model text,
  dashboard_widgets jsonb not null default '["tasks","projects","conversations","calendar","automations","memory","spotify"]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Proyectos, tareas y documentos
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '',
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived')),
  color text not null default '#7c6cff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_user_idx on public.projects (user_id, updated_at desc);
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  description text not null default '',
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_user_idx on public.tasks (user_id, status, due_date);
create index tasks_project_idx on public.tasks (project_id);
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  title text not null default 'Sin título',
  content text not null default '',
  kind text not null default 'document' check (kind in ('note', 'document', 'report', 'plan', 'summary')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index documents_user_idx on public.documents (user_id, updated_at desc);
create index documents_project_idx on public.documents (project_id);
create trigger documents_updated_at before update on public.documents
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Archivos (los binarios viven en el bucket privado "files")
-- ---------------------------------------------------------------------------
create table public.files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  name text not null,
  mime_type text not null,
  size_bytes integer not null,
  storage_path text not null unique,
  extracted_text text,
  created_at timestamptz not null default now()
);
create index files_user_idx on public.files (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Conversaciones
-- ---------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  title text not null default 'Nueva conversación',
  provider text not null default 'anthropic',
  model text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index conversations_user_idx on public.conversations (user_id, updated_at desc);
create trigger conversations_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  tool_events jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

-- ---------------------------------------------------------------------------
-- Memoria
-- ---------------------------------------------------------------------------
create table public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  category text not null default 'context' check (category in ('preference', 'fact', 'context', 'goal')),
  content text not null check (char_length(content) between 1 and 2000),
  source text not null default 'user' check (source in ('user', 'ai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index memories_user_idx on public.memories (user_id, project_id);
create trigger memories_updated_at before update on public.memories
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Integraciones OAuth (tokens cifrados con AES-256-GCM en el servidor)
-- ---------------------------------------------------------------------------
create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider text not null check (provider in ('google', 'spotify')),
  account_label text,
  scopes text[] not null default '{}',
  auto_approve boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);
create trigger integrations_updated_at before update on public.integrations
  for each row execute function public.set_updated_at();

-- Tokens en tabla separada SIN políticas RLS: sólo el service role (servidor) puede leerlos.
create table public.integration_tokens (
  integration_id uuid primary key references public.integrations (id) on delete cascade,
  access_token_enc text not null,
  refresh_token_enc text,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Acciones externas que requieren aprobación explícita del usuario
create table public.pending_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete cascade,
  automation_run_id uuid,
  tool_name text not null,
  summary text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'executed', 'failed')),
  result jsonb,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index pending_actions_user_idx on public.pending_actions (user_id, status, created_at desc);

-- ---------------------------------------------------------------------------
-- Automatizaciones
-- ---------------------------------------------------------------------------
create table public.automations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  prompt text not null check (char_length(prompt) between 1 and 8000),
  frequency text not null check (frequency in ('hourly', 'daily', 'weekly')),
  run_hour smallint not null default 8 check (run_hour between 0 and 23),
  run_weekday smallint not null default 1 check (run_weekday between 0 and 6),
  timezone text not null default 'UTC',
  save_as_document boolean not null default true,
  enabled boolean not null default true,
  next_run_at timestamptz,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index automations_due_idx on public.automations (enabled, next_run_at);
create trigger automations_updated_at before update on public.automations
  for each row execute function public.set_updated_at();

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  automation_id uuid not null references public.automations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  output text,
  error text,
  document_id uuid references public.documents (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index automation_runs_idx on public.automation_runs (automation_id, started_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['projects','tasks','documents','files','conversations','messages','memories','pending_actions','automations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Las integraciones guardan tokens: el cliente puede leer metadatos y borrar,
-- los tokens están en integration_tokens, inaccesible para el cliente.
alter table public.integrations enable row level security;
create policy "read own integrations" on public.integrations
  for select using (user_id = auth.uid());
create policy "delete own integrations" on public.integrations
  for delete using (user_id = auth.uid());
create policy "update own integrations" on public.integrations
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Las altas de integraciones las hace el servidor tras validar el flujo OAuth.

alter table public.integration_tokens enable row level security;
revoke all on public.integration_tokens from anon, authenticated;

-- Los resultados de automatizaciones los escribe el servidor; el usuario los lee.
alter table public.automation_runs enable row level security;
create policy "read own runs" on public.automation_runs
  for select using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Storage: bucket privado, cada usuario sólo accede a su carpeta {user_id}/...
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 20971520)
on conflict (id) do nothing;

create policy "users read own files" on storage.objects
  for select using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users upload own files" on storage.objects
  for insert with check (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users delete own files" on storage.objects
  for delete using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Permisos explícitos de la Data API (RLS sigue filtrando por usuario)
-- ---------------------------------------------------------------------------
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on
  public.profiles, public.projects, public.tasks, public.documents, public.files,
  public.conversations, public.messages, public.memories, public.pending_actions,
  public.automations
to authenticated;
grant select, update, delete on public.integrations to authenticated;
grant select on public.automation_runs to authenticated;
grant all on all tables in schema public to service_role;
revoke all on public.integration_tokens from authenticated, anon;
