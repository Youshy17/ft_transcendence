-- Applied once, inside the migration runner's transaction.
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY, email varchar(255) NOT NULL UNIQUE,
  password_hash varchar(255), role text[] NOT NULL DEFAULT ARRAY['player']::text[],
  created_at timestamptz NOT NULL DEFAULT now()
);
DO $$
BEGIN
  IF (SELECT data_type FROM information_schema.columns WHERE table_schema='auth' AND table_name='users' AND column_name='role') <> 'ARRAY' THEN
    IF EXISTS (SELECT 1 FROM auth.users WHERE role IS NULL OR role NOT IN ('user','moderator','player','admin','manager','organizer')) THEN
      RAISE EXCEPTION 'Unmapped legacy roles. Agree on mapping and migrate them explicitly before retrying.';
    END IF;
    ALTER TABLE auth.users ALTER COLUMN role DROP DEFAULT;
    ALTER TABLE auth.users ALTER COLUMN role TYPE text[] USING (CASE WHEN role = 'user' THEN ARRAY['player']::text[] WHEN role IN ('moderator','manager') THEN ARRAY['organizer']::text[] ELSE ARRAY[role::text] END);
  END IF;
END $$;
ALTER TABLE auth.users ALTER COLUMN role SET DEFAULT ARRAY['player']::text[], ALTER COLUMN role SET NOT NULL, ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS google_id varchar(255), ADD COLUMN IF NOT EXISTS two_factor_enabled boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS disabled_at timestamptz, ADD COLUMN IF NOT EXISTS last_login_at timestamptz, ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
-- A duplicate normalized email aborts the migration instead of merging accounts.
UPDATE auth.users SET email=lower(trim(email)) WHERE email<>lower(trim(email));
CREATE UNIQUE INDEX IF NOT EXISTS auth_users_google_id_unique ON auth.users(google_id);
CREATE UNIQUE INDEX IF NOT EXISTS auth_users_email_unique ON auth.users(email);
ALTER TABLE auth.users ADD CONSTRAINT auth_users_lower_email CHECK (email=lower(trim(email)));
CREATE TABLE IF NOT EXISTS auth.processed_events (event_id uuid PRIMARY KEY, processed_at timestamptz NOT NULL DEFAULT now());
