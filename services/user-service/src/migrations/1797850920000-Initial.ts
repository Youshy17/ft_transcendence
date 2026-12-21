import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The tables of user-service when migrations started (December 2026), as TypeORM builds them from the entities.
 * A database made before by `synchronize` already has them (see database/open-database.ts): there, this is only recorded.
 */
export class Initial1797850920000 implements MigrationInterface {
  name = 'Initial1797850920000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('users')) return;
    await queryRunner.query(`CREATE TYPE "users_roles_enum" AS ENUM('admin', 'player', 'organizer')`);
    await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "email" character varying(255) NOT NULL, "first_name" character varying(100) NOT NULL, "last_name" character varying(100) NOT NULL, "username" character varying(50) NOT NULL, "date_of_birth" date NOT NULL, "nationality" character varying(100) NOT NULL, "avatar_file" character varying(60), "bio" text, "is_verified" boolean NOT NULL DEFAULT false, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "deleted_by_id" uuid, "roles" "users_roles_enum" array NOT NULL DEFAULT '{player}', CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "UQ_fe0bb3f6520ee0469504521e710" UNIQUE ("username"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE TYPE "friendships_status_enum" AS ENUM('pending', 'accepted', 'rejected', 'blocked')`);
    await queryRunner.query(`CREATE TABLE "friendships" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "requester_id" uuid NOT NULL, "addressee_id" uuid NOT NULL, "status" "friendships_status_enum" NOT NULL DEFAULT 'pending', "cooldown_until" TIMESTAMP WITH TIME ZONE, "blocked_by_id" uuid, "responded_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_2697f4d8948008ebd0784fe79c7" UNIQUE ("requester_id", "addressee_id"), CONSTRAINT "CHK_aa604c6098c552a07870df5b43" CHECK ("requester_id" <> "addressee_id"), CONSTRAINT "PK_08af97d0be72942681757f07bc8" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE TABLE "processed_events" ("event_id" uuid NOT NULL, "processed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_585a690352092645ee665d70ac2" PRIMARY KEY ("event_id"))`);
    await queryRunner.query(`CREATE TYPE "player_profiles_position_enum" AS ENUM('goalkeeper', 'defender', 'midfielder', 'forward')`);
    await queryRunner.query(`CREATE TYPE "player_profiles_preferred_foot_enum" AS ENUM('left', 'right', 'both')`);
    await queryRunner.query(`CREATE TABLE "player_profiles" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "position" "player_profiles_position_enum" NOT NULL, "preferred_foot" "player_profiles_preferred_foot_enum" NOT NULL, "height" real NOT NULL, "weight" real NOT NULL, "jersey_number" smallint NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "REL_03f7484ff0d724537b22f741fa" UNIQUE ("user_id"), CONSTRAINT "PK_60488bbe49c4612fce78e0a1875" PRIMARY KEY ("id"))`);
    await queryRunner.query(`ALTER TABLE "friendships" ADD CONSTRAINT "FK_4cf3c68ed4a5a9fde8d4c2b7319" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "friendships" ADD CONSTRAINT "FK_01b0760fd2402d21f12c6dc5f89" FOREIGN KEY ("addressee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "player_profiles" ADD CONSTRAINT "FK_03f7484ff0d724537b22f741fa3" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "player_profiles" DROP CONSTRAINT "FK_03f7484ff0d724537b22f741fa3"`);
    await queryRunner.query(`ALTER TABLE "friendships" DROP CONSTRAINT "FK_01b0760fd2402d21f12c6dc5f89"`);
    await queryRunner.query(`ALTER TABLE "friendships" DROP CONSTRAINT "FK_4cf3c68ed4a5a9fde8d4c2b7319"`);
    await queryRunner.query(`DROP TABLE "player_profiles"`);
    await queryRunner.query(`DROP TYPE "player_profiles_preferred_foot_enum"`);
    await queryRunner.query(`DROP TYPE "player_profiles_position_enum"`);
    await queryRunner.query(`DROP TABLE "processed_events"`);
    await queryRunner.query(`DROP TABLE "friendships"`);
    await queryRunner.query(`DROP TYPE "friendships_status_enum"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TYPE "users_roles_enum"`);
  }
}
