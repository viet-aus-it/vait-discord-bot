// bin/feature-name-job.ts: one-shot process, exits when done. Imports the slice's utils directly (no DI container).
import { Result } from 'oxide.ts';

import { doWork } from '../src/feature-name/utils';
import { disconnectDb } from '../src/shared/db';
import { loadEnv } from '../src/shared/lib/load-env';
import { logger } from '../src/shared/telemetry/logger';
import { recordSpanError, tracer } from '../src/shared/telemetry/tracer';
import { shutdownTelemetry } from './telemetry';

const handleJob = async () => {
  const op = await Result.safe(doWork());
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-feature-name-job-failed');
    logger.error('[feature-name-job]: Job failed', op.unwrapErr());
    return 1;
  }

  logger.info('[feature-name-job]: Job complete');
  return 0;
};

const featureNameJob = async () => {
  loadEnv();
  logger.info('[feature-name-job]: STARTING');

  const result = await tracer.startActiveSpan('featureNameJob', async (span) => {
    const op = await Result.safe(handleJob());
    span.end();
    return op;
  });

  const exitCode = result.isOk() ? result.unwrap() : 1;
  // Drop disconnectDb() if the job never touches the DB. Result.safe keeps a cleanup failure from skipping process.exit.
  await Result.safe(Promise.all([disconnectDb(), shutdownTelemetry()]));
  process.exit(exitCode);
};

featureNameJob();
