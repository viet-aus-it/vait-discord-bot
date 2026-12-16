import { Result } from 'oxide.ts';

import { getDiscordClient } from '../src/clients';
import { disconnectDb } from '../src/clients/db';
import { processBirthdayGuild } from '../src/slash-commands/birthday/announcements';
import { listBirthdayAnnouncementGuilds } from '../src/slash-commands/server-settings/utils';
import { sydney } from '../src/utils/date';
import { loadEnv } from '../src/utils/load-env';
import { logger } from '../src/utils/logger';
import { recordSpanError, setSpanAttributes, tracer } from '../src/utils/tracer';
import { shutdownTelemetry } from './telemetry';

async function handleBirthdayAnnouncements() {
  const { TOKEN: token } = loadEnv();
  if (sydney(new Date()).time < '09:00:00') {
    setSpanAttributes({ 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'before_schedule' });
    return 0;
  }
  const settings = await Result.safe(listBirthdayAnnouncementGuilds());
  if (settings.isErr()) {
    const error = settings.unwrapErr();
    recordSpanError(error, 'err-birthday-list-guilds-failed');
    setSpanAttributes({ 'bot.birthday.success': false });
    logger.error('[birthday]: Could not list configured guilds', error);
    return 1;
  }
  const guilds = settings.unwrap();
  if (!guilds.length) {
    setSpanAttributes({ 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'no_configured_guilds' });
    return 0;
  }

  const client = await getDiscordClient({ token });
  let exitCode = 0;
  try {
    for (const { guildId } of guilds) {
      await tracer.startActiveSpan('birthdayAnnouncements.guild', async (span) => {
        setSpanAttributes({ 'discord.guild.id': guildId, 'bot.birthday.mode': 'scheduled' });
        try {
          const result = await Result.safe(client.guilds.fetch(guildId).then((guild) => processBirthdayGuild(guild, 'scheduled')));
          if (result.isErr()) {
            const error = result.unwrapErr();
            recordSpanError(error, 'err-birthday-scheduled-guild-failed');
            setSpanAttributes({ 'bot.birthday.success': false });
            logger.error('[birthday]: Guild processing failed', { guildId, error, stack: error.stack });
            exitCode = 1;
          }
        } finally {
          span.end();
        }
      });
    }
    return exitCode;
  } finally {
    await client.destroy();
  }
}

logger.info('[birthday]: Scheduled job started');
void tracer.startActiveSpan('birthdayAnnouncements', async (span) => {
  setSpanAttributes({ 'bot.birthday.mode': 'scheduled' });
  try {
    const result = await Result.safe(handleBirthdayAnnouncements());
    if (result.isErr()) {
      const error = result.unwrapErr();
      recordSpanError(error, 'err-birthday-scheduled-job-failed');
      logger.error('[birthday]: Scheduled job failed', error);
    }
    process.exitCode = result.unwrapOr(1);
    setSpanAttributes({ 'bot.birthday.success': process.exitCode === 0 });
  } finally {
    logger.info('[birthday]: Scheduled job completed');
    span.end();
    await Promise.all([disconnectDb(), shutdownTelemetry()]);
  }
});
