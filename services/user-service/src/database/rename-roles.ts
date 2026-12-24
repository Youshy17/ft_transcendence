import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * One-time fix for databases from before "roles": renames users.role to users.roles, and the value
 * manager to organizer. It runs before openDatabase, whose synchronize would otherwise drop the old
 * column and the roles in it. Each step checks first, so it is safe on every start.
 */
const RENAME = `
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'role') THEN
    ALTER TABLE users RENAME COLUMN role TO roles;
  END IF;
  IF to_regtype('users_role_enum') IS NOT NULL AND to_regtype('users_roles_enum') IS NULL THEN
    ALTER TYPE users_role_enum RENAME TO users_roles_enum;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = to_regtype('users_roles_enum')::oid AND enumlabel = 'manager') THEN
    ALTER TYPE users_roles_enum RENAME VALUE 'manager' TO 'organizer';
  END IF;
END $$;`;

const logger = new Logger('RenameRoles');

/** retries while Postgres starts up, and throws in the end: skipping the rename would lose the roles */
export async function renameRoles(url: string | undefined, tries = 20): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const db = new DataSource({ type: 'postgres', url });
    try {
      await db.initialize();
      await db.query(RENAME);
      return;
    } catch (error) {
      if (attempt >= tries) throw error;
      logger.warn(`database not ready (${(error as Error).message}), trying again in 3 s`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    } finally {
      if (db.isInitialized) await db.destroy();
    }
  }
}
