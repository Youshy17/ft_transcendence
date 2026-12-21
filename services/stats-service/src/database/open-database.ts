import { Logger } from '@nestjs/common';
import { DataSource, DataSourceOptions } from 'typeorm';

const logger = new Logger('Database');

/**
 * Opens the database and runs the migrations of src/migrations that it has not run yet, each in its own
 * transaction. Tables change only this way: `synchronize` is off.
 *
 * A database made before migrations (December 2026) has tables but no `migrations` table. On it,
 * `synchronize` runs one last time, so it matches the entities; the first migration is then only recorded.
 */
export async function openDatabase(options: DataSourceOptions, firstTable: string): Promise<DataSource> {
  const dataSource = await new DataSource(options).initialize();
  try {
    const [{ beforeMigrations }] = await dataSource.query(
      `SELECT to_regclass($1) IS NULL AND to_regclass($2) IS NOT NULL AS "beforeMigrations"`,
      [options.migrationsTableName ?? 'migrations', firstTable],
    );
    if (beforeMigrations) {
      logger.log('a database from before migrations: synchronize runs one last time');
      await dataSource.synchronize();
    }
    const ran = await dataSource.runMigrations({ transaction: 'each' });
    for (const migration of ran) logger.log(`migration ${migration.name} done`);
    return dataSource;
  } catch (error) {
    await dataSource.destroy();
    throw error;
  }
}
