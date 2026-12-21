import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The tables of stats-service when migrations started (December 2026), as TypeORM builds them from the entities.
 * A database made before by `synchronize` already has them (see database/open-database.ts): there, this is only recorded.
 */
export class Initial1797850920000 implements MigrationInterface {
  name = 'Initial1797850920000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('tournaments')) return;
    await queryRunner.query(`CREATE TYPE "tournaments_status_enum" AS ENUM('registration_open', 'in_progress', 'completed', 'cancelled')`);
    await queryRunner.query(`CREATE TABLE "tournaments" ("tournament_id" uuid NOT NULL, "name" character varying(255), "format" character varying(50), "status" "tournaments_status_enum" NOT NULL, "started_at" TIMESTAMP WITH TIME ZONE, "completed_at" TIMESTAMP WITH TIME ZONE, "winner_team_id" uuid, "matches_played" integer NOT NULL DEFAULT '0', "goals" integer NOT NULL DEFAULT '0', "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "tournaments_counters" CHECK (matches_played >= 0 AND goals >= 0), CONSTRAINT "PK_3706fd71bbb31e3b215ef5bdab0" PRIMARY KEY ("tournament_id"))`);
    await queryRunner.query(`CREATE TABLE "processed_events" ("event_id" uuid NOT NULL, "processed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_585a690352092645ee665d70ac2" PRIMARY KEY ("event_id"))`);
    await queryRunner.query(`CREATE TYPE "teams_status_enum" AS ENUM('registered', 'withdrawn', 'deleted')`);
    await queryRunner.query(`CREATE TABLE "teams" ("team_id" uuid NOT NULL, "tournament_id" uuid NOT NULL, "name" character varying(255), "status" "teams_status_enum" NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_10ccce4d7d878c221ee7c5c8057" PRIMARY KEY ("team_id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_85bce610ca3a492d9c23de8ad2" ON "teams"  ("tournament_id") `);
    await queryRunner.query(`CREATE TABLE "team_tournament_stats" ("tournament_id" uuid NOT NULL, "team_id" uuid NOT NULL, "played" integer NOT NULL DEFAULT '0', "won" integer NOT NULL DEFAULT '0', "drawn" integer NOT NULL DEFAULT '0', "lost" integer NOT NULL DEFAULT '0', "goals_for" integer NOT NULL DEFAULT '0', "goals_against" integer NOT NULL DEFAULT '0', "clean_sheets" integer NOT NULL DEFAULT '0', "yellow_cards" integer NOT NULL DEFAULT '0', "red_cards" integer NOT NULL DEFAULT '0', CONSTRAINT "team_stats_counters" CHECK (played >= 0 AND won >= 0 AND drawn >= 0 AND lost >= 0 AND goals_for >= 0 AND goals_against >= 0
   AND clean_sheets >= 0 AND yellow_cards >= 0 AND red_cards >= 0), CONSTRAINT "PK_68cb11f3c97c61a57a96dab1d36" PRIMARY KEY ("tournament_id", "team_id"))`);
    await queryRunner.query(`CREATE TYPE "applied_match_events_type_enum" AS ENUM('goal', 'card')`);
    await queryRunner.query(`CREATE TYPE "applied_match_events_card_enum" AS ENUM('yellow', 'red')`);
    await queryRunner.query(`CREATE TABLE "applied_match_events" ("match_event_id" uuid NOT NULL, "match_id" uuid NOT NULL, "tournament_id" uuid NOT NULL, "type" "applied_match_events_type_enum" NOT NULL, "team_id" uuid NOT NULL, "player_id" uuid NOT NULL, "assist_player_id" uuid, "own_goal" boolean NOT NULL DEFAULT false, "card" "applied_match_events_card_enum", "reversed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_062e7b9d822616855ca8cf1b3f6" PRIMARY KEY ("match_event_id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_eac9998a4d59351d5a974bd09f" ON "applied_match_events"  ("match_id") `);
    await queryRunner.query(`CREATE TABLE "match_appearances" ("match_id" uuid NOT NULL, "user_id" uuid NOT NULL, "tournament_id" uuid NOT NULL, "team_id" uuid NOT NULL, "started" boolean NOT NULL, "match_event_id" uuid, "counted" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_93d73dc2570d562d980796a2854" PRIMARY KEY ("match_id", "user_id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_b0ee8bfa218694e8b0cf9bb7d7" ON "match_appearances"  ("match_event_id") `);
    await queryRunner.query(`CREATE TABLE "player_tournament_stats" ("tournament_id" uuid NOT NULL, "user_id" uuid NOT NULL, "team_id" uuid, "matches_played" integer NOT NULL DEFAULT '0', "starts" integer NOT NULL DEFAULT '0', "goals" integer NOT NULL DEFAULT '0', "own_goals" integer NOT NULL DEFAULT '0', "assists" integer NOT NULL DEFAULT '0', "yellow_cards" integer NOT NULL DEFAULT '0', "red_cards" integer NOT NULL DEFAULT '0', CONSTRAINT "player_stats_counters" CHECK (matches_played >= 0 AND starts >= 0 AND goals >= 0 AND own_goals >= 0 AND assists >= 0
   AND yellow_cards >= 0 AND red_cards >= 0), CONSTRAINT "PK_cef6613e68e4e23b1cabc6a8ab3" PRIMARY KEY ("tournament_id", "user_id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_d722c872c91b5acb0a1ce5a214" ON "player_tournament_stats"  ("user_id") `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_d722c872c91b5acb0a1ce5a214"`);
    await queryRunner.query(`DROP TABLE "player_tournament_stats"`);
    await queryRunner.query(`DROP INDEX "IDX_b0ee8bfa218694e8b0cf9bb7d7"`);
    await queryRunner.query(`DROP TABLE "match_appearances"`);
    await queryRunner.query(`DROP INDEX "IDX_eac9998a4d59351d5a974bd09f"`);
    await queryRunner.query(`DROP TABLE "applied_match_events"`);
    await queryRunner.query(`DROP TYPE "applied_match_events_card_enum"`);
    await queryRunner.query(`DROP TYPE "applied_match_events_type_enum"`);
    await queryRunner.query(`DROP TABLE "team_tournament_stats"`);
    await queryRunner.query(`DROP INDEX "IDX_85bce610ca3a492d9c23de8ad2"`);
    await queryRunner.query(`DROP TABLE "teams"`);
    await queryRunner.query(`DROP TYPE "teams_status_enum"`);
    await queryRunner.query(`DROP TABLE "processed_events"`);
    await queryRunner.query(`DROP TABLE "tournaments"`);
    await queryRunner.query(`DROP TYPE "tournaments_status_enum"`);
  }
}
