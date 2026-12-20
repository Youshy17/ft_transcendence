-- Existing installations may already have 001 applied with the old constraint.
ALTER TABLE auth.users DROP CONSTRAINT IF EXISTS auth_users_roles_valid;
-- Legacy manager/moderator map to organizer; user maps to player.
-- Unknown roles abort instead of being silently granted or removed.
UPDATE auth.users AS u
SET role = ARRAY(
  SELECT DISTINCT CASE r
    WHEN 'manager' THEN 'organizer'
    WHEN 'moderator' THEN 'organizer'
    WHEN 'user' THEN 'player'
    ELSE r END
  FROM unnest(u.role) AS roles(r)
)
WHERE role && ARRAY['manager','moderator','user']::text[];
ALTER TABLE auth.users ADD CONSTRAINT auth_users_roles_valid CHECK (
  array_ndims(role)=1 AND cardinality(role)>0
  AND array_position(role,NULL) IS NULL
  AND role <@ ARRAY['admin','player','organizer']::text[]
  AND cardinality(role)=(
    (CASE WHEN 'admin'=ANY(role) THEN 1 ELSE 0 END)
    +(CASE WHEN 'player'=ANY(role) THEN 1 ELSE 0 END)
    +(CASE WHEN 'organizer'=ANY(role) THEN 1 ELSE 0 END)
  )
);
ALTER TABLE auth.users
  ADD COLUMN IF NOT EXISTS roles_event_at timestamptz,
  ADD COLUMN IF NOT EXISTS lifecycle_event_at timestamptz;
