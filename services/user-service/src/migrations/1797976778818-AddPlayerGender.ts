import { MigrationInterface, QueryRunner } from 'typeorm';

/** the player's gender, male or female. Player profiles made before it have none (null) until their player sets it */
export class AddPlayerGender1797976778818 implements MigrationInterface {
  name = 'AddPlayerGender1797976778818';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "player_profiles_gender_enum" AS ENUM('male', 'female')`);
    await queryRunner.query(`ALTER TABLE "player_profiles" ADD "gender" "player_profiles_gender_enum"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "player_profiles" DROP COLUMN "gender"`);
    await queryRunner.query(`DROP TYPE "player_profiles_gender_enum"`);
  }
}
