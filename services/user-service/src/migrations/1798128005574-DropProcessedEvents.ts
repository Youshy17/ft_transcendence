import { MigrationInterface, QueryRunner } from 'typeorm';

/** user-service only publishes events, so it never needs this table */
export class DropProcessedEvents1798128005574 implements MigrationInterface {
  name = 'DropProcessedEvents1798128005574';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "processed_events"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "processed_events" ("event_id" uuid NOT NULL, "processed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_585a690352092645ee665d70ac2" PRIMARY KEY ("event_id"))`);
  }
}
