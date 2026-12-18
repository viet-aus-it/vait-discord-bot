# Build a Scheduled Background Task

Create a standalone script that runs on a schedule, outside the main bot process, to perform maintenance or notifications.

## Prerequisites

- Completed [Build Your First Slash Command](./01-your-first-slash-command.md)
- Familiarity with [Database Schema](../../reference/04-database-schema.md)

## Step 1: Create the Script

Jobs call functions in the owning slice's `utils.ts` and never call `getDbClient()` directly. Reputation logs belong to the reputation slice, so add the query to `src/reputation/utils.ts` (merge the imports with the existing ones):

```typescript
import { lt } from 'drizzle-orm';

import { getDbClient } from '../shared/db';
import { reputationLog } from '../shared/db/schema/schema';

export const cleanupOldLogs = async () => {
  const db = getDbClient();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  return db.delete(reputationLog).where(lt(reputationLog.createdAt, thirtyDaysAgo)).returning({ id: reputationLog.id });
};
```

Create `bin/cleanup-old-logs.ts`:

```typescript
import { Result } from 'oxide.ts';

import { cleanupOldLogs } from '../src/reputation/utils';
import { loadEnv } from '../src/shared/lib/load-env';
import { logger } from '../src/shared/telemetry/logger';
import { shutdownTelemetry } from './telemetry';

const cleanup = async () => {
  loadEnv();
  logger.info('[cleanup-old-logs]: Starting cleanup');

  const result = await Result.safe(cleanupOldLogs());

  if (result.isErr()) {
    logger.error('[cleanup-old-logs]: Failed to clean up', result.unwrapErr());
    await shutdownTelemetry();
    process.exit(1);
  }

  logger.info(`[cleanup-old-logs]: Removed ${result.unwrap().length} old logs`);
  await shutdownTelemetry();
  process.exit(0);
};

cleanup();
```

Key parts:

- `loadEnv()` only validates `process.env` with zod and returns the typed result. It does not read the `.env` file. Values are injected by `dotenvx run --` in dev and by `env_file` in Docker
- `process.exit(0)` on success, `process.exit(1)` on failure, after flushing telemetry with `shutdownTelemetry()`
- Wrap the operation in `Result.safe()` for error handling

See [Error Handling](../../reference/08-error-handling.md) for the Result type API reference.

## Step 2: Add a pnpm Script

Add to `package.json` under `"scripts"`, following the pattern of the existing `build:referrals` script:

```json
"cleanup:old-logs": "dotenvx run -- oxnode --import ./bin/telemetry.ts ./bin/cleanup-old-logs.ts"
```

Run it manually to verify:

```bash
pnpm run cleanup:old-logs
```

You should see the log output: "Starting cleanup" followed by "Removed X old logs".

## Step 3: Script That Uses the Discord Client

For tasks that need to send messages (reminders, thread bumps), initialise the Discord client:

```typescript
import { getDiscordClient } from '../src/shared/discord/client';
import { loadEnv } from '../src/shared/lib/load-env';
import { logger } from '../src/shared/telemetry/logger';
import { shutdownTelemetry } from './telemetry';

const notify = async () => {
  const env = loadEnv();
  const client = await getDiscordClient({ token: env.TOKEN });

  const channel = client.channels.cache.get('CHANNEL_ID');
  if (channel?.isSendable()) {
    await channel.send('Scheduled notification!');
  }

  logger.info('[notify]: Done');
  await shutdownTelemetry();
  process.exit(0);
};

notify();
```

## Step 4: Schedule It

These scripts run outside the bot process. In production they are compiled to `.cjs` bundles and run as one-shot services in `docker-compose.production.yml` (see `autobump`, `broadcast-reminder`, `cleanup-referrals` and `birthday-announcements`), each triggered by the deployment host's scheduler such as cron. A service looks like this:

```yaml
autobump:
  image: ghcr.io/viet-aus-it/discord-bot:production
  env_file: '.env.production'
  command: ['--import', '/app/build/server/telemetry.cjs', '--enable-source-maps', '/app/build/server/autobump.cjs']
  environment:
    - OTEL_SERVICE_NAME=vait-discord-bot-autobump
```

Adding a new production job means adding the script to the build entries and a matching service in that Compose file. Not every script has a pnpm script, `autobump`, `broadcast-reminder` and `cleanup-expired-referrals` do not. Confirm the build config and scheduler with the deployment owner.

The birthday announcement job is an example of a task run by the deployment host's scheduler. After applying the birthday migration through the existing migration service, add the job to the existing host crontab using `0 23 * * *` on a UTC host. It runs at 23:00 UTC, which is 9 AM AEST or 10 AM AEDT on the next Sydney calendar date. Run this command from the deployment directory:

```sh
docker compose -f docker-compose.production.yml run --rm --no-deps birthday-announcements
```

Confirm the scheduler and Compose file with the deployment owner. See the [Server Admin Guide](../users/03-admin-guide.md#preview-or-run-announcements) for manual recovery.

The host cron determines when the job runs. Scheduled and normal manual runs use the same Australia/Sydney calendar date and skip a date already processed. The processor saves that date after successful delivery, including when no members qualify. A scheduled and manual run that overlap before either records success can both send announcements. The once-daily schedule provides no automatic same-day retry. After a missed or failed run, wait for the scheduled job to finish, check the announcement channel for partial delivery, then use `/birthday-admin run` to recover on the same Sydney date.

## Step 5: Add Span Tracing

Wrap your task's main logic in a span to track execution in the OTel pipeline:

```typescript
import type { Span } from '@opentelemetry/api';
import { Result } from 'oxide.ts';

import { cleanupOldLogs } from '../src/reputation/utils';
import { loadEnv } from '../src/shared/lib/load-env';
import { recordSpanError, tracer } from '../src/shared/telemetry/tracer';
import { shutdownTelemetry } from './telemetry';

const handleCleanup = async (span: Span) => {
  const op = await Result.safe(cleanupOldLogs());
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-cleanup-old-logs-failed');
    return 1;
  }
  span.setAttribute('bot.cleanup.count', op.unwrap().length);
  return 0;
};

const cleanup = async () => {
  loadEnv();

  const result = await tracer.startActiveSpan('cleanupOldLogs', async (span) => {
    const op = await Result.safe(handleCleanup(span));
    span.end();
    return op;
  });

  const exitCode = result.unwrapOr(1);
  await shutdownTelemetry();
  process.exit(exitCode);
};
```

Wrap the span logic in `Result.safe` and return that result from the callback after `span.end()`, so the span always ends. The `result.isOk()` check then happens outside the span, as in `bin/autobump.ts`. Record failures with `recordSpanError` (this sets the span status to `Error` and `error.type`). In bin scripts, return an exit code from the span callback and call `process.exit()` after the span ends, never inside it.

See [Span Lifecycle](../../reference/09-telemetry.md#span-lifecycle) for rules on ending spans and graceful shutdown, and [Why OpenTelemetry](../../explanation/01-architecture.md#why-opentelemetry) for the wide events pattern.

## What's Next

- [Permission-Based Access Control](./07-permission-based-access.md)
- The `bin/` directory has production examples: `autobump.ts`, `broadcast-reminder.ts`, `cleanup-expired-referrals.ts`
- [pnpm Scripts](../../reference/02-pnpm-scripts.md) for all available scripts
