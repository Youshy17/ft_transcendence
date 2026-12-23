-- Email verification. Accounts that existed before this migration count as verified.
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
UPDATE auth.users SET email_verified_at = COALESCE(created_at, now()) WHERE email_verified_at IS NULL;
