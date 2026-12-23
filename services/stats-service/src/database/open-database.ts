import { Logger } from '@nestjs/common';
import { DataSource, DataSourceOptions } from 'typeorm';

const logger = new Logger('Database');

/**
 * Opens the database and runs the migrations of src/migrations that it has not run yet, each in its own
 * transaction. Tables change only this way: `synchronize` is off.
 *
 * A database made before migrations (December 2026) has tables but no `migrations` table. On it, the
 * migrations run too (the first one is only recorded: its tables are there), then `synchronize` runs one last
 * time, for what older code left different from the entities. In that order synchronize never builds what a
 * later migration builds, so that migration does not fail.
 */
export async function openDatabase(options: DataSourceOptions, firstTable: string): Promise<DataSource> {
  const dataSource = await new DataSource(options).initialize();
  try {
    const [{ beforeMigrations }] = await dataSource.query(
      `SELECT to_regclass($1) IS NULL AND to_regclass($2) IS NOT NULL AS "beforeMigrations"`,
      [options.migrationsTableName ?? 'migrations', firstTable],
    );
    const ran = await dataSource.runMigrations({ transaction: 'each' });
    for (const migration of ran) logger.log(`migration ${migration.name} done`);
    if (beforeMigrations) {
      logger.log('a database from before migrations: synchronize runs one last time');
      await dataSource.synchronize();
    }
    return dataSource;
  } catch (error) {
    await dataSource.destroy();
    throw error;
  }
}
