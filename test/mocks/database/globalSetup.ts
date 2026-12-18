import childProcess from 'node:child_process';

import { PostgreSqlContainer } from '@testcontainers/postgresql';

import { loadEnv } from '../../../src/shared/lib/load-env';

const setupDb = (databaseUrl?: string) => {
  console.log('Running Drizzle Push');
  if (databaseUrl) {
    process.env.DATABASE_URL = databaseUrl;
  }
  childProcess.execSync('pnpm exec drizzle-kit push', {
    env: {
      ...process.env,
      ENABLE_OTEL: 'false',
      OTEL_DEBUG: 'false',
      DATABASE_URL: process.env.DATABASE_URL,
    },
  });
  console.log('Drizzle Push ran');
};

/**
 * In local, start a separate database container using Testcontainers
 */
const localSetup = async () => {
  console.log('Starting Database');
  const db = await new PostgreSqlContainer('postgres:17-alpine').start();
  const databaseUrl = db.getConnectionUri();
  console.log('Database is running at', databaseUrl);

  setupDb(databaseUrl);

  return async function teardown() {
    console.log('Stopping Database');
    await db.stop();
    console.log('Database stopped');
  };
};

/**
 * in CI, we will use GitHub Actions to attach a service container to test,
 * therefore, testcontainers isn't needed.
 */
const ciSetup = async () => {
  loadEnv();
  console.log('Database is running at', process.env.DATABASE_URL);

  setupDb();

  return async function teardown() {
    console.log('Tearing down db...');
  };
};

export const setup = async () => {
  const isInCI = !!process.env.CI;
  return isInCI ? ciSetup() : localSetup();
};
