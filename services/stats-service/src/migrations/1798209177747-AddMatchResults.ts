import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMatchResults1798209177747 implements MigrationInterface {
    name = 'AddMatchResults1798209177747'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "match_results" ("match_id" uuid NOT NULL, "tournament_id" uuid NOT NULL, "home_team_id" uuid NOT NULL, "away_team_id" uuid NOT NULL, "home_score" smallint NOT NULL, "away_score" smallint NOT NULL, "winner_team_id" uuid, "counted_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_e9d504d20c43a4b5cdb355e7f8e" PRIMARY KEY ("match_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_36a1689688468fd25a39d72fab" ON "match_results"  ("tournament_id") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "stats"."IDX_36a1689688468fd25a39d72fab"`);
        await queryRunner.query(`DROP TABLE "match_results"`);
    }

}
