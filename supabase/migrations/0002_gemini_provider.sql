-- Permite elegir Google Gemini como proveedor de IA por defecto.
alter table public.profiles drop constraint if exists profiles_default_provider_check;
alter table public.profiles
  add constraint profiles_default_provider_check
  check (default_provider in ('anthropic', 'openai', 'gemini'));
