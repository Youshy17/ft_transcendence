// Only for the TypeORM CLI (npm run migration:generate). The app opens its database in app.module.ts.
import { DataSource } from 'typeorm';
import { MIGRATIONS } from '../migrations/index.js';

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  uuidExtension: 'pgcrypto',
  entities: [`${__dirname}/../**/*.entity.js`],
  migrations: MIGRATIONS,
});
