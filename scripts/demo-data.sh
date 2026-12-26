#!/bin/bash
# Demo tournaments, teams and matches, for development. The site must be running (make up).
#   ./scripts/demo-data.sh add       create them (about a minute)
#   ./scripts/demo-data.sh goal      add a goal to a live demo match, to see the pages update
#   ./scripts/demo-data.sh remove    delete them; everything else stays
set -eo pipefail
cd "$(dirname "$0")/.."

# demo accounts end with @demo.example; demo tournaments belong to organizer@demo.example
sql() { docker compose exec -T postgres sh -c 'psql -qtA -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'; }
# demo-data.js refuses to run in production: only this command is told "development", the services stay in production
js() { docker compose exec -T -e NODE_ENV=development auth-service node - "$1" < scripts/demo-data.js; }

add() {
  if [ "$(sql <<< "SELECT to_regclass('matches.outbox') IS NULL")" = t ]; then
    echo "match-service has not created its tables yet (matches.outbox is missing). Is it running and healthy? (make ps)"
    exit 1
  fi
  if [ "$(sql <<< "SELECT count(*) FROM auth.users WHERE email LIKE '%@demo.example'")" != 0 ]; then
    echo "There is already demo data. Remove it first: ./scripts/demo-data.sh remove"
    exit 1
  fi
  trap 'echo "Stopped before the end. Clean up with: ./scripts/demo-data.sh remove"' ERR

  echo "Accounts..."
  js accounts
  sql <<< "UPDATE users.users SET roles = '{player,organizer}' WHERE email = 'organizer@demo.example';
           UPDATE auth.users  SET role  = '{player,organizer}' WHERE email = 'organizer@demo.example';"
  echo "Tournaments and matches..."
  js tournaments

  # The services only know "now": move what was played to the last days.
  sql <<'SQL'
BEGIN;
CREATE TEMP TABLE moved AS
  SELECT m.id, CASE WHEN t.name = 'Demo Winter Cup' THEN 12 - 3 * m.round
                    WHEN t.name = 'Demo League' THEN 6 - 2 * m.round
                    ELSE 1 END * interval '1 day' AS ago
  FROM matches.matches m
  JOIN competition.tournaments t ON t.id = m.tournament_id
  JOIN auth.users u ON u.id = t.created_by_id AND u.email = 'organizer@demo.example'
  WHERE m.status = 'finished';
UPDATE matches.matches m SET started_at = started_at - ago, finished_at = finished_at - ago FROM moved WHERE moved.id = m.id;
UPDATE competition.tournaments t
SET start_date = t.start_date - d.ago, registration_deadline = t.registration_deadline - d.ago - interval '1 day',
    started_at = t.started_at - d.ago, completed_at = t.completed_at - interval '6 days'
FROM (VALUES ('Demo Winter Cup', interval '9 days'), ('Demo League', interval '4 days'), ('Demo Cup', interval '1 day')) AS d (name, ago), auth.users u
WHERE t.name = d.name AND u.id = t.created_by_id AND u.email = 'organizer@demo.example';
COMMIT;
SQL
  echo "Done. Log in as organizer@demo.example or amine_saidi@demo.example, password: demo-pitch-2026"
}

remove() {
  sql <<'SQL'
BEGIN;
CREATE TEMP TABLE demo_users AS SELECT id FROM auth.users WHERE email LIKE '%@demo.example';
CREATE TEMP TABLE demo_tournaments AS
  SELECT id FROM competition.tournaments WHERE created_by_id = (SELECT id FROM auth.users WHERE email = 'organizer@demo.example');
DO $$
DECLARE busy text;
BEGIN
  SELECT string_agg(DISTINCT t.name, ', ') INTO busy FROM competition.tournaments t
  WHERE t.id NOT IN (SELECT id FROM demo_tournaments)
    AND (t.id IN (SELECT tournament_id FROM competition.team_members WHERE user_id IN (SELECT id FROM demo_users))
      OR t.id IN (SELECT tournament_id FROM competition.tournament_moderators WHERE user_id IN (SELECT id FROM demo_users)));
  IF busy IS NOT NULL THEN
    RAISE EXCEPTION 'Nothing was removed: demo accounts take part in real tournaments (%). Take them out first.', busy;
  END IF;
END $$;
DELETE FROM matches.outbox WHERE payload->>'tournamentId' IN (SELECT id::text FROM demo_tournaments);
DELETE FROM matches.matches WHERE tournament_id IN (SELECT id FROM demo_tournaments);
DELETE FROM stats.applied_match_events WHERE tournament_id IN (SELECT id FROM demo_tournaments);
DELETE FROM stats.match_appearances WHERE tournament_id IN (SELECT id FROM demo_tournaments);
DELETE FROM stats.player_tournament_stats WHERE tournament_id IN (SELECT id FROM demo_tournaments);
DELETE FROM stats.team_tournament_stats WHERE tournament_id IN (SELECT id FROM demo_tournaments);
DELETE FROM stats.teams WHERE tournament_id IN (SELECT id FROM demo_tournaments);
DELETE FROM stats.tournaments WHERE tournament_id IN (SELECT id FROM demo_tournaments);
DELETE FROM competition.fixtures WHERE tournament_id IN (SELECT id FROM demo_tournaments);
DELETE FROM competition.tournaments WHERE id IN (SELECT id FROM demo_tournaments);
DELETE FROM competition.team_requests WHERE user_id IN (SELECT id FROM demo_users);
DELETE FROM notifications.notifications WHERE user_id IN (SELECT id FROM demo_users);
DELETE FROM users.users WHERE id IN (SELECT id FROM demo_users);
DELETE FROM auth.users WHERE id IN (SELECT id FROM demo_users);
SELECT 'Removed ' || (SELECT count(*) FROM demo_tournaments) || ' demo tournaments and ' || (SELECT count(*) FROM demo_users) || ' demo accounts.';
COMMIT;
SQL
}

case "$1" in
  add) add ;;
  goal) js goal ;;
  remove) remove ;;
  *) sed -n '2,5p' "$0" ;;
esac
