import { Logger } from '@nestjs/common';
import { DataSource, DataSourceOptions } from 'typeorm';

const logger = new Logger('Database');

/**
 * Opens the database and runs the pending migrations, each in its own transaction.
 * An old database without a migrations table also gets one synchronize, after the migrations,
 * so synchronize never creates something that a migration would then try to create again.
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
