import { MigrationInterface, QueryRunner } from 'typeorm';

/** the public API was removed (December 2026), and its keys with it */
export class DropApiKeys1797850980000 implements MigrationInterface {
  name = 'DropApiKeys1797850980000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "api_keys"`);
  }

  public async down(): Promise<void> {
    // nothing to restore: no code uses API keys any more
  }
}
