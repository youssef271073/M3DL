-- ============================================================
-- M3DL Command Center — restricted database role (PRODUCTION)
-- Run ONCE in the Supabase SQL editor, then set CONTROL_DATABASE_URL
-- in the m3dl-control Vercel project to the new role's connection string:
--   postgresql://m3dl_control:<password>@db.<ref>.supabase.co:5432/postgres
--
-- Why: the Control API only needs to READ the platform and WRITE its own
-- state (audit / flags / switches / health history in AppSettings).
-- With this role a compromised control deployment still cannot touch
-- users, payments, chats or drop tables.
-- ============================================================

--1) create the login role (choose a strong password, store it in Vercel env)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'm3dl_control') THEN
    CREATE ROLE m3dl_control WITH LOGIN PASSWORD 'CHANGE_ME_strong_password';
  END IF;
END $$;

GRANT CONNECT ON DATABASE postgres TO m3dl_control;
GRANT USAGE ON SCHEMA public TO m3dl_control;

--2) read: everything the overview/security modules display
GRANT SELECT ON ALL TABLES IN SCHEMA public TO m3dl_control;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO m3dl_control;

--3) write: ONLY AppSettings (audit trail, feature flags, master switches,
--   health history, login rate-limits, handoff nonces, TOTP state)
REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM m3dl_control;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM m3dl_control;
GRANT INSERT, UPDATE, DELETE ON TABLE "AppSettings" TO m3dl_control;

--4) sanity: the control must NOT see auth schema or write anything else
--   (Supabase keeps auth/storage in their own schemas; we never granted them)

-- Verify as the new role:
--   SELECT current_user, count(*) FROM "AppSettings";        -- works
--   SELECT count(*) FROM "User";                              -- works (read)
--   UPDATE "User" SET name = 'x';                             -- must FAIL
