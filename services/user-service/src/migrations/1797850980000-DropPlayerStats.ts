import { MigrationInterface, QueryRunner } from 'typeorm';

/** player_stats is an unused table left in databases made before December 2026 */
export class DropPlayerStats1797850980000 implements MigrationInterface {
  name = 'DropPlayerStats1797850980000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "player_stats"`);
  }

  public async down(): Promise<void> {
    // nothing to restore: no code used the table
  }
}
