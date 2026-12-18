import { afterAll, afterEach, beforeAll } from 'vitest';

import { logger } from '../../../src/shared/telemetry/logger';
import { server } from './server';

beforeAll(() => {
  server.listen();
  logger.silent = true;
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
  logger.silent = false;
});
