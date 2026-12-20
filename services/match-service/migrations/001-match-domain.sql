CREATE TABLE IF NOT EXISTS matches.matches (
  id uuid PRIMARY KEY,
  tournament_id uuid NOT NULL,
  round integer,
  knockout boolean NOT NULL DEFAULT false,
  home_team_id uuid NOT NULL,
  away_team_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'live', 'finished', 'cancelled')),
  scheduled_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  home_score integer NOT NULL DEFAULT 0 CHECK (home_score >= 0),
  away_score integer NOT NULL DEFAULT 0 CHECK (away_score >= 0),
  decided_by text CHECK (decided_by IN ('regular', 'extra_time', 'penalties')),
  penalties_home integer CHECK (penalties_home >= 0),
  penalties_away integer CHECK (penalties_away >= 0),
  winner_team_id uuid,
  started_by_id uuid,
  finished_by_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (home_team_id <> away_team_id)
);

CREATE INDEX IF NOT EXISTS matches_tournament_status_idx
  ON matches.matches (tournament_id, status);
CREATE INDEX IF NOT EXISTS matches_scheduled_at_idx
  ON matches.matches (scheduled_at);

CREATE TABLE IF NOT EXISTS matches.lineups (
  match_id uuid NOT NULL REFERENCES matches.matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  team_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('starter', 'bench')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, user_id)
);

CREATE TABLE IF NOT EXISTS matches.match_events (
  id uuid PRIMARY KEY,
  match_id uuid NOT NULL REFERENCES matches.matches(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('goal', 'card', 'substitution')),
  team_id uuid NOT NULL,
  minute integer NOT NULL CHECK (minute BETWEEN 0 AND 130),
  player_id uuid NOT NULL,
  assist_player_id uuid,
  own_goal boolean NOT NULL DEFAULT false,
  card text CHECK (card IN ('yellow', 'red')),
  player_in_id uuid,
  created_by_id uuid NOT NULL,
  deleted_at timestamptz,
  deleted_by_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valid_goal_fields CHECK (
    type <> 'goal' OR (card IS NULL AND player_in_id IS NULL AND (NOT own_goal OR assist_player_id IS NULL))
  ),
  CONSTRAINT valid_card_fields CHECK (
    type <> 'card' OR (card IS NOT NULL AND assist_player_id IS NULL AND player_in_id IS NULL AND NOT own_goal)
  ),
  CONSTRAINT valid_substitution_fields CHECK (
    type <> 'substitution' OR (player_in_id IS NOT NULL AND card IS NULL AND assist_player_id IS NULL AND NOT own_goal)
  )
);

CREATE INDEX IF NOT EXISTS match_events_match_minute_idx
  ON matches.match_events (match_id, minute);

CREATE TABLE IF NOT EXISTS matches.processed_events (
  event_id uuid PRIMARY KEY,
  processed_at timestamptz NOT NULL DEFAULT now()
);
