-- Migration 3: Grant DML privileges on public tables to service_role (server-only admin client)
-- Supabase projects with tightened default privileges only grant REFERENCES/TRIGGER/TRUNCATE
-- to service_role unless SELECT/INSERT/UPDATE/DELETE are explicitly granted.
-- anon remains completely revoked; authenticated remains strictly scoped by existing grants & RLS.

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO service_role;

-- Keep migration history internal-only
REVOKE ALL ON public.schema_migrations FROM anon, authenticated;
