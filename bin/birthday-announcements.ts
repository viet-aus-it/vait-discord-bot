import { getDiscordClient } from '../src/clients';
import { disconnectDb, getDbClient } from '../src/clients/db';
import { processBirthdayGuild } from '../src/slash-commands/birthday/announcements';
import { birthdayError, sydney } from '../src/slash-commands/birthday/utils';
import { loadEnv } from '../src/utils/load-env';
import { logger } from '../src/utils/logger';
import { tracer } from '../src/utils/tracer';
import { shutdownTelemetry } from './telemetry';

async function run() {
  if (sydney(new Date()).time < '09:00:00') return;
  const settings = await getDbClient().query.serverChannelsSettings.findMany({
    where: { birthdayChannel: { isNotNull: true } },
    columns: { guildId: true },
  });
  if (!settings.length) return;
  const client = await getDiscordClient({ token: loadEnv().TOKEN });
  try {
    for (const { guildId } of settings) {
      try {
        const guild = await client.guilds.fetch(guildId);
        await processBirthdayGuild(guild, 'scheduled');
      } catch {
        birthdayError('scheduled-guild');
        logger.warn('[birthday]: Guild processing failed', { guildId });
        process.exitCode = 1;
      }
    }
  } finally {
    await client.destroy();
  }
}

logger.info('[birthday]: Scheduled job started');
void tracer.startActiveSpan('birthdayAnnouncements', async (span) => {
  try {
    await run();
  } catch {
    birthdayError('scheduled-job');
    process.exitCode = 1;
  } finally {
    logger.info('[birthday]: Scheduled job completed');
    span.end();
    await Promise.all([disconnectDb(), shutdownTelemetry()]);
  }
});
