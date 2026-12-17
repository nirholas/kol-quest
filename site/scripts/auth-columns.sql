-- Columns Better Auth 1.7 requires. Additive and safe to run more than once.
-- Databases created with `npm run db:push` after this change already have them.
--   psql "$DATABASE_URL" -f scripts/auth-columns.sql
BEGIN;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS banned boolean DEFAULT false;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS ban_reason text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS ban_expires timestamp;
ALTER TABLE "session" ADD COLUMN IF NOT EXISTS impersonated_by text;
ALTER TABLE wallet_address ADD COLUMN IF NOT EXISTS is_primary boolean DEFAULT false;
COMMIT;
