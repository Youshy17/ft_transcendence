import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The tables of competition-service when migrations started (December 2026), as TypeORM builds them from the entities.
 * A database made before by `synchronize` already has them (see database/open-database.ts): there, this is only recorded.
 */
export class Initial1797850920000 implements MigrationInterface {
  name = 'Initial1797850920000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('tournaments')) return;
    await queryRunner.query(`CREATE TYPE "tournaments_format_enum" AS ENUM('single_elimination', 'round_robin')`);
    await queryRunner.query(`CREATE TYPE "tournaments_status_enum" AS ENUM('draft', 'registration_open', 'registration_closed', 'in_progress', 'completed', 'cancelled')`);
    await queryRunner.query(`CREATE TYPE "tournaments_seeding_enum" AS ENUM('random', 'manual')`);
    await queryRunner.query(`CREATE TABLE "tournaments" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" character varying(100) NOT NULL, "description" text, "format" "tournaments_format_enum" NOT NULL, "status" "tournaments_status_enum" NOT NULL DEFAULT 'draft', "start_date" TIMESTAMP WITH TIME ZONE NOT NULL, "end_date" TIMESTAMP WITH TIME ZONE, "registration_deadline" TIMESTAMP WITH TIME ZONE NOT NULL, "min_teams" smallint NOT NULL DEFAULT '2', "max_teams" smallint NOT NULL DEFAULT '16', "min_players_per_team" smallint NOT NULL DEFAULT '1', "max_players_per_team" smallint NOT NULL DEFAULT '11', "legs" smallint NOT NULL DEFAULT '1', "half_duration_minutes" smallint NOT NULL DEFAULT '45', "points_win" smallint NOT NULL DEFAULT '3', "points_draw" smallint NOT NULL DEFAULT '1', "points_loss" smallint NOT NULL DEFAULT '0', "seeding" "tournaments_seeding_enum" NOT NULL DEFAULT 'random', "winner_team_id" uuid, "started_at" TIMESTAMP WITH TIME ZONE, "completed_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6d5d129da7a80cf99e8ad4833a9" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_tournaments_status" ON "tournaments"  ("status") `);
    await queryRunner.query(`CREATE TABLE "tournament_moderators" ("tournament_id" uuid NOT NULL, "user_id" uuid NOT NULL, "assigned_by_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_13493c0e0782003cb45c4be0389" PRIMARY KEY ("tournament_id", "user_id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_tournament_moderators_user" ON "tournament_moderators"  ("user_id") `);
    await queryRunner.query(`CREATE TABLE "processed_events" ("event_id" uuid NOT NULL, "processed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_585a690352092645ee665d70ac2" PRIMARY KEY ("event_id"))`);
    await queryRunner.query(`CREATE TABLE "team_members" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "team_id" uuid NOT NULL, "tournament_id" uuid NOT NULL, "user_id" uuid NOT NULL, "joined_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ca3eae89dcf20c9fd95bf7460aa" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_team_members_user" ON "team_members"  ("user_id") `);
    await queryRunner.query(`CREATE INDEX "IDX_team_members_team" ON "team_members"  ("team_id") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_team_members_tournament_user" ON "team_members"  ("tournament_id", "user_id") `);
    await queryRunner.query(`CREATE TYPE "tournament_teams_status_enum" AS ENUM('forming', 'pending', 'approved', 'rejected')`);
    await queryRunner.query(`CREATE TABLE "tournament_teams" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "tournament_id" uuid NOT NULL, "name" character varying(50) NOT NULL, "name_key" character varying(50) NOT NULL, "short_name" character varying(5), "logo_url" character varying(500), "leader_id" uuid NOT NULL, "captain_id" uuid, "status" "tournament_teams_status_enum" NOT NULL DEFAULT 'forming', "seed" smallint, "submitted_at" TIMESTAMP WITH TIME ZONE, "reviewed_at" TIMESTAMP WITH TIME ZONE, "reviewed_by_id" uuid, "rejection_reason" character varying(300), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_e5e9835d1cc7678bc6f8b9cb4cc" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_tournament_teams_status" ON "tournament_teams"  ("tournament_id", "status") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_tournament_teams_name" ON "tournament_teams"  ("tournament_id", "name_key") WHERE "deleted_at" IS NULL`);
    await queryRunner.query(`CREATE TYPE "fixtures_status_enum" AS ENUM('waiting', 'scheduled', 'live', 'finished', 'bye', 'cancelled')`);
    await queryRunner.query(`CREATE TYPE "fixtures_decided_by_enum" AS ENUM('regular', 'extra_time', 'penalties')`);
    await queryRunner.query(`CREATE TYPE "fixtures_next_slot_enum" AS ENUM('home', 'away')`);
    await queryRunner.query(`CREATE TABLE "fixtures" ("id" uuid NOT NULL, "tournament_id" uuid NOT NULL, "round" smallint NOT NULL, "position" smallint NOT NULL, "leg" smallint NOT NULL DEFAULT '1', "home_team_id" uuid, "away_team_id" uuid, "status" "fixtures_status_enum" NOT NULL, "scheduled_at" TIMESTAMP WITH TIME ZONE, "home_score" smallint, "away_score" smallint, "winner_team_id" uuid, "decided_by" "fixtures_decided_by_enum", "next_fixture_id" uuid, "next_slot" "fixtures_next_slot_enum", "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a84e62c0b5acf494007959e67e6" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_fixtures_tournament_status" ON "fixtures"  ("tournament_id", "status") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_fixtures_slot" ON "fixtures"  ("tournament_id", "round", "position", "leg") `);
    await queryRunner.query(`CREATE TYPE "team_requests_type_enum" AS ENUM('invite', 'join')`);
    await queryRunner.query(`CREATE TYPE "team_requests_status_enum" AS ENUM('pending', 'accepted', 'rejected', 'cancelled')`);
    await queryRunner.query(`CREATE TABLE "team_requests" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "type" "team_requests_type_enum" NOT NULL, "status" "team_requests_status_enum" NOT NULL DEFAULT 'pending', "team_id" uuid NOT NULL, "tournament_id" uuid NOT NULL, "user_id" uuid NOT NULL, "message" character varying(200), "created_by_id" uuid NOT NULL, "responded_by_id" uuid, "responded_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_11860d906290f929c95868ee7f1" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_team_requests_team_status" ON "team_requests"  ("team_id", "status") `);
    await queryRunner.query(`CREATE INDEX "IDX_team_requests_user_status" ON "team_requests"  ("user_id", "status") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_team_requests_pending" ON "team_requests"  ("team_id", "user_id") WHERE "status" = 'pending'`);
    await queryRunner.query(`ALTER TABLE "tournament_moderators" ADD CONSTRAINT "FK_8a4c56dfd54cce0f610146cf22b" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "team_members" ADD CONSTRAINT "FK_fdad7d5768277e60c40e01cdcea" FOREIGN KEY ("team_id") REFERENCES "tournament_teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "tournament_teams" ADD CONSTRAINT "FK_1a8faed6cf5e1669d40b3a8b762" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "fixtures" ADD CONSTRAINT "FK_f417700d331af89fd3433311959" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "fixtures" ADD CONSTRAINT "FK_67178c81d6df427c32d5cb9be1a" FOREIGN KEY ("home_team_id") REFERENCES "tournament_teams"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "fixtures" ADD CONSTRAINT "FK_11f1afdc843168c6b3e5865700c" FOREIGN KEY ("away_team_id") REFERENCES "tournament_teams"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "team_requests" ADD CONSTRAINT "FK_6a58a8ec58111618a2a6c46de92" FOREIGN KEY ("team_id") REFERENCES "tournament_teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "team_requests" DROP CONSTRAINT "FK_6a58a8ec58111618a2a6c46de92"`);
    await queryRunner.query(`ALTER TABLE "fixtures" DROP CONSTRAINT "FK_11f1afdc843168c6b3e5865700c"`);
    await queryRunner.query(`ALTER TABLE "fixtures" DROP CONSTRAINT "FK_67178c81d6df427c32d5cb9be1a"`);
    await queryRunner.query(`ALTER TABLE "fixtures" DROP CONSTRAINT "FK_f417700d331af89fd3433311959"`);
    await queryRunner.query(`ALTER TABLE "tournament_teams" DROP CONSTRAINT "FK_1a8faed6cf5e1669d40b3a8b762"`);
    await queryRunner.query(`ALTER TABLE "team_members" DROP CONSTRAINT "FK_fdad7d5768277e60c40e01cdcea"`);
    await queryRunner.query(`ALTER TABLE "tournament_moderators" DROP CONSTRAINT "FK_8a4c56dfd54cce0f610146cf22b"`);
    await queryRunner.query(`DROP INDEX "UQ_team_requests_pending"`);
    await queryRunner.query(`DROP INDEX "IDX_team_requests_user_status"`);
    await queryRunner.query(`DROP INDEX "IDX_team_requests_team_status"`);
    await queryRunner.query(`DROP TABLE "team_requests"`);
    await queryRunner.query(`DROP TYPE "team_requests_status_enum"`);
    await queryRunner.query(`DROP TYPE "team_requests_type_enum"`);
    await queryRunner.query(`DROP INDEX "UQ_fixtures_slot"`);
    await queryRunner.query(`DROP INDEX "IDX_fixtures_tournament_status"`);
    await queryRunner.query(`DROP TABLE "fixtures"`);
    await queryRunner.query(`DROP TYPE "fixtures_next_slot_enum"`);
    await queryRunner.query(`DROP TYPE "fixtures_decided_by_enum"`);
    await queryRunner.query(`DROP TYPE "fixtures_status_enum"`);
    await queryRunner.query(`DROP INDEX "UQ_tournament_teams_name"`);
    await queryRunner.query(`DROP INDEX "IDX_tournament_teams_status"`);
    await queryRunner.query(`DROP TABLE "tournament_teams"`);
    await queryRunner.query(`DROP TYPE "tournament_teams_status_enum"`);
    await queryRunner.query(`DROP INDEX "UQ_team_members_tournament_user"`);
    await queryRunner.query(`DROP INDEX "IDX_team_members_team"`);
    await queryRunner.query(`DROP INDEX "IDX_team_members_user"`);
    await queryRunner.query(`DROP TABLE "team_members"`);
    await queryRunner.query(`DROP TABLE "processed_events"`);
    await queryRunner.query(`DROP INDEX "IDX_tournament_moderators_user"`);
    await queryRunner.query(`DROP TABLE "tournament_moderators"`);
    await queryRunner.query(`DROP INDEX "IDX_tournaments_status"`);
    await queryRunner.query(`DROP TABLE "tournaments"`);
    await queryRunner.query(`DROP TYPE "tournaments_seeding_enum"`);
    await queryRunner.query(`DROP TYPE "tournaments_status_enum"`);
    await queryRunner.query(`DROP TYPE "tournaments_format_enum"`);
  }
}
