import { Result } from 'oxide.ts';

import { loadEnv } from '../src/shared/lib/load-env';
import { logger } from '../src/shared/telemetry/logger';
import { recordSpanError, tracer } from '../src/shared/telemetry/tracer';
import { cleanupExpiredCode } from '../src/slash-commands/referral/utils';
import { shutdownTelemetry } from './telemetry';

const handleCleanup = async () => {
  const op = await Result.safe(cleanupExpiredCode());
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-cleanup-referrals-failed');
    logger.error('[cleanup-expired-referrals]: Error cleaning up expired referrals', op.unwrapErr());
    return 1;
  }

  logger.info('[cleanup-expired-referrals]: Removed expired referrals');
  return 0;
};

const cleanup = async () => {
  loadEnv();
  logger.info('[cleanup-expired-referrals]: CLEANING UP EXPIRED REFERRALS');

  const result = await tracer.startActiveSpan('cleanupExpiredReferrals', async (span) => {
    const op = await Result.safe(handleCleanup());
    span.end();
    return op;
  });

  const exitCode = result.unwrapOr(1);
  await shutdownTelemetry();
  process.exit(exitCode);
};

cleanup();
