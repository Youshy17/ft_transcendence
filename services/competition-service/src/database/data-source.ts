// For the TypeORM command line only (npm run migration:generate, see the README).
// The service opens its database in app.module.ts.
import { DataSource } from 'typeorm';
import { MIGRATIONS } from '../migrations/index.js';

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  uuidExtension: 'pgcrypto',
  entities: [`${__dirname}/../**/*.entity.js`],
  migrations: MIGRATIONS,
});
