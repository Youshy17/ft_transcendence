import { MigrationInterface, QueryRunner } from "typeorm";

export class AddImages1798288949174 implements MigrationInterface {
    name = 'AddImages1798288949174'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "images" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "tournament_id" uuid NOT NULL, "content_type" character varying(20) NOT NULL, "data" bytea NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1fe148074c6a1a91b63cb9ee3c9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_images_tournament" ON "images"  ("tournament_id") `);
        await queryRunner.query(`ALTER TABLE "tournaments" ADD "cover_url" character varying(500)`);
        await queryRunner.query(`ALTER TABLE "images" ADD CONSTRAINT "FK_49486d972f932816b3e2b847abf" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "images" DROP CONSTRAINT "FK_49486d972f932816b3e2b847abf"`);
        await queryRunner.query(`ALTER TABLE "tournaments" DROP COLUMN "cover_url"`);
        await queryRunner.query(`DROP INDEX "competition"."IDX_images_tournament"`);
        await queryRunner.query(`DROP TABLE "images"`);
    }

}
