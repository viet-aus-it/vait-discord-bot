import { Result } from 'oxide.ts';

import { getDiscordClient } from '../src/clients';
import { disconnectDb } from '../src/clients/db';
import { processBirthdayGuild } from '../src/slash-commands/birthday/announcements';
import { birthdayError } from '../src/slash-commands/birthday/utils';
import { listBirthdayAnnouncementGuilds } from '../src/slash-commands/server-settings/utils';
import { sydney } from '../src/utils/date';
import { loadEnv } from '../src/utils/load-env';
import { logger } from '../src/utils/logger';
import { setSpanAttributes, tracer } from '../src/utils/tracer';
import { shutdownTelemetry } from './telemetry';

async function handleBirthdayAnnouncements(token: string) {
  if (sydney(new Date()).time < '09:00:00') {
    setSpanAttributes({ 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'before_schedule' });
    return 0;
  }
  const settings = await Result.safe(listBirthdayAnnouncementGuilds());
  if (settings.isErr()) {
    birthdayError('list-guilds');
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
            birthdayError('scheduled-guild');
            logger.warn('[birthday]: Guild processing failed', { guildId });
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
    const result = await Result.safe(handleBirthdayAnnouncements(loadEnv().TOKEN));
    if (result.isErr()) birthdayError('scheduled-job');
    process.exitCode = result.unwrapOr(1);
    setSpanAttributes({ 'bot.birthday.success': process.exitCode === 0 });
  } catch {
    birthdayError('scheduled-job');
    process.exitCode = 1;
  } finally {
    logger.info('[birthday]: Scheduled job completed');
    span.end();
    await Promise.all([disconnectDb(), shutdownTelemetry()]);
  }
});
