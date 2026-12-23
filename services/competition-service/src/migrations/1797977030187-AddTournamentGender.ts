import { MigrationInterface, QueryRunner } from 'typeorm';

/** who may play in a tournament: men, women or mixed. Tournaments made before it are mixed */
export class AddTournamentGender1797977030187 implements MigrationInterface {
  name = 'AddTournamentGender1797977030187';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "tournaments_gender_enum" AS ENUM('men', 'women', 'mixed')`);
    await queryRunner.query(`ALTER TABLE "tournaments" ADD "gender" "tournaments_gender_enum" NOT NULL DEFAULT 'mixed'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "tournaments" DROP COLUMN "gender"`);
    await queryRunner.query(`DROP TYPE "tournaments_gender_enum"`);
  }
}
