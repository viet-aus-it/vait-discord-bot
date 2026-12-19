import { Result } from 'oxide.ts';

import { processBirthdayGuild } from '../src/birthday/announcements';
import { listBirthdayAnnouncementGuilds } from '../src/server-settings/utils';
import { disconnectDb } from '../src/shared/db';
import { getDiscordClient } from '../src/shared/discord/client';
import { loadEnv } from '../src/shared/lib/load-env';
import { logger } from '../src/shared/telemetry/logger';
import { recordSpanError, setSpanAttributes, tracer } from '../src/shared/telemetry/tracer';
import { shutdownTelemetry } from './telemetry';

const handleBirthdayAnnouncements = async () => {
  const { TOKEN: token } = loadEnv();
  const settings = await Result.safe(listBirthdayAnnouncementGuilds());
  if (settings.isErr()) {
    const error = settings.unwrapErr();
    recordSpanError(error, 'err-birthday-list-guilds-failed');
    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.reason': 'list-guilds-failed' });
    logger.error('[birthday]: Could not list configured guilds', error);
    return 1;
  }
  const guilds = settings.unwrap();
  if (!guilds.length) {
    setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'no-configured-guilds' });
    return 0;
  }

  const client = await getDiscordClient({ token });
  let exitCode = 0;
  const announceGuild = async (guildId: string) => processBirthdayGuild(await client.guilds.fetch(guildId));
  const processGuilds = async () => {
    for (const { guildId } of guilds) {
      await tracer.startActiveSpan('birthdayAnnouncements.guild', async (span) => {
        setSpanAttributes({ 'discord.guild.id': guildId, 'bot.birthday.mode': 'scheduled' });
        const result = await Result.safe(announceGuild(guildId));
        if (result.isErr()) {
          const error = result.unwrapErr();
          recordSpanError(error, 'err-birthday-scheduled-guild-failed');
          logger.error('[birthday]: Guild processing failed', { guildId, error, stack: error.stack });
          setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.reason': 'guild-failed' });
          exitCode = 1;
        }
        span.end();
      });
    }
  };
  const processed = await Result.safe(processGuilds());
  await client.destroy();
  if (processed.isErr()) throw processed.unwrapErr();
  return exitCode;
};

const birthdayAnnouncements = async () => {
  logger.info('[birthday]: Scheduled job started');
  const exitCode = await tracer.startActiveSpan('birthdayAnnouncements', async (span) => {
    setSpanAttributes({ 'bot.birthday.mode': 'scheduled' });
    const result = await Result.safe(handleBirthdayAnnouncements());
    if (result.isErr()) {
      const error = result.unwrapErr();
      recordSpanError(error, 'err-birthday-scheduled-job-failed');
      logger.error('[birthday]: Scheduled job failed', error);
    }
    const code = result.unwrapOr(1);
    setSpanAttributes(code === 0 ? { 'bot.birthday.success': true } : { 'bot.birthday.success': false, 'bot.birthday.reason': 'job-failed' });
    logger.info('[birthday]: Scheduled job completed');
    span.end();
    return code;
  });
  // A cleanup failure must not skip process.exit and leave the job with an unhandled rejection instead of its real exit code.
  await Result.safe(Promise.all([disconnectDb(), shutdownTelemetry()]));
  process.exit(exitCode);
};

void birthdayAnnouncements();
