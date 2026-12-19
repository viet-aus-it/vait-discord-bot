import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { relations } from './schema/relations';

let db: ReturnType<typeof createDb> | undefined;

const createDb = () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  return drizzle({ client: pool, relations });
};

export const getDbClient = () => {
  if (!db) db = createDb();
  return db;
};

export type DbTransaction = Parameters<Parameters<ReturnType<typeof getDbClient>['transaction']>[0]>[0];

export const disconnectDb = async () => {
  if (db) {
    await db.$client.end();
    db = undefined;
  }
};
