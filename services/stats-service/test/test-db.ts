import { PGlite } from '@electric-sql/pglite';
import { DataSource } from 'typeorm';
import { AppliedMatchEvent } from '../src/ledger/applied-match-event.entity.js';
import { CountedResult } from '../src/ledger/counted-result.entity.js';
import { ProcessedEvent } from '../src/messaging/processed-event.entity.js';
import { MIGRATIONS } from '../src/migrations/index.js';
import { MatchAppearance } from '../src/players/match-appearance.entity.js';
import { PlayerTournamentStats } from '../src/players/player-tournament-stats.entity.js';
import { TeamTournamentStats } from '../src/teams/team-tournament-stats.entity.js';
import { Team } from '../src/teams/team.entity.js';
import { Tournament } from '../src/tournaments/tournament.entity.js';

/** PGlite (a real Postgres that runs inside Node) behind the small part of the "pg" API that TypeORM uses */
function pgliteDriver(db: PGlite) {
  const client = {
    async query(sql: string, params: unknown[] = []) {
      const { rows, affectedRows } = await db.query(sql, params as any[]);
      return { rows, rowCount: affectedRows || rows.length, command: sql.trim().split(/\s/)[0].toUpperCase() };
    },
    on() {},
    removeListener() {},
  };
  return {
    Pool: class {
      on() {}
      connect(done: (err: unknown, c: typeof client, release: () => void) => void) { done(null, client, () => {}); }
      end(done: () => void) { void db.close().then(done); }
    },
  };
}

/** the real schema, built by the migrations, in memory: no container needed */
export async function testDb(): Promise<DataSource> {
  return new DataSource({
    type: 'postgres',
    driver: pgliteDriver(new PGlite()),
    installExtensions: false,
    migrations: MIGRATIONS,
    migrationsRun: true,
    entities: [
      Tournament, Team, TeamTournamentStats, PlayerTournamentStats, MatchAppearance, AppliedMatchEvent, CountedResult,
      ProcessedEvent,
    ],
  }).initialize();
}
