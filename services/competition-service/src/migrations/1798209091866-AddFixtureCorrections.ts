import { MigrationInterface, QueryRunner } from "typeorm";

export class AddFixtureCorrections1798209091866 implements MigrationInterface {
    name = 'AddFixtureCorrections1798209091866'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "fixtures" ADD "awarded" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "fixtures" ADD "corrected_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "fixtures" ADD "corrected_by_id" uuid`);
        await queryRunner.query(`ALTER TABLE "fixtures" ADD "correction_reason" character varying(500)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "fixtures" DROP COLUMN "correction_reason"`);
        await queryRunner.query(`ALTER TABLE "fixtures" DROP COLUMN "corrected_by_id"`);
        await queryRunner.query(`ALTER TABLE "fixtures" DROP COLUMN "corrected_at"`);
        await queryRunner.query(`ALTER TABLE "fixtures" DROP COLUMN "awarded"`);
    }

}
