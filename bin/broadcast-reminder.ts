import type { Span } from '@opentelemetry/api';
import { ChannelType } from 'discord.js';
import { Result } from 'oxide.ts';

import { formatReminderMessage, getReminderByTime, removeReminders } from '../src/reminder/utils';
import { getReminderChannels } from '../src/server-settings/utils';
import { getDiscordClient } from '../src/shared/discord/client';
import { getCurrentUnixTime } from '../src/shared/lib/date';
import { loadEnv } from '../src/shared/lib/load-env';
import { logger } from '../src/shared/telemetry/logger';
import { recordSpanError, tracer } from '../src/shared/telemetry/tracer';
import { shutdownTelemetry } from './telemetry';

const handleBroadcast = async (span: Span, token: string) => {
  const queryTime = getCurrentUnixTime();
  span.setAttribute('bot.reminder.query_time', queryTime);

  const reminders = await Result.safe(getReminderByTime(getCurrentUnixTime()));
  if (reminders.isErr()) {
    recordSpanError(reminders.unwrapErr(), 'err-broadcast-reminder-query-failed');
    logger.error(`[broadcast-reminder]: Cannot retrieve reminders. Query Time: ${queryTime}`, reminders.unwrapErr());
    return 1;
  }

  const remindersData = reminders.unwrap();
  span.setAttribute('bot.reminder.count', remindersData.length);

  if (remindersData.length === 0) {
    logger.info(`[broadcast-reminder]: No reminders to broadcast. Query Time: ${queryTime}`);
    return 0;
  }

  const client = await getDiscordClient({ token });

  const guildIds = [...new Set(remindersData.map((reminder) => reminder.guildId))];
  const reminderChannels = await Result.safe(getReminderChannels(guildIds));
  if (reminderChannels.isErr()) {
    recordSpanError(reminderChannels.unwrapErr(), 'err-broadcast-reminder-channels-failed');
    logger.error('[broadcast-reminder]: Cannot retrieve reminder channels', reminderChannels.unwrapErr());
    return 1;
  }
  const channelsByGuild = reminderChannels.unwrap();

  const jobs: Array<Promise<Result<unknown, Error>>> = [];
  for (const reminder of remindersData) {
    const guild = client.guilds.cache.find((g) => g.available && g.id === reminder.guildId);
    if (!guild) {
      logger.info(`[broadcast-reminder]: Cannot find guild ${reminder.guildId} for reminder`);
      continue;
    }

    if (!channelsByGuild.has(guild.id)) {
      logger.info(`[broadcast-reminder]: Cannot find reminder channel settings for guild ${reminder.guildId}`);
      continue;
    }

    const data = channelsByGuild.get(guild.id);
    if (!data) {
      logger.info(`[broadcast-reminder]: Cannot unwrap reminder channel for guild ${reminder.guildId}`);
      continue;
    }
    const channel = client.channels.cache.get(data);
    if (!channel) {
      logger.info(`[broadcast-reminder]: Cannot find reminder channel id ${data} for guild ${reminder.guildId}`);
      continue;
    }
    if (channel.type !== ChannelType.GuildText) {
      logger.info(`[broadcast-reminder]: Reminder channel id ${data} for guild ${reminder.guildId} is not a text channel`);
      continue;
    }

    logger.info(`[broadcast-reminder]: Broadcasting reminder ${reminder.id} in guild ${guild.name} (${guild.id})`);
    const message = formatReminderMessage(reminder);
    // Wrap at creation: a fast rejection before the final await would be unhandled.
    jobs.push(Result.safe(channel.send(message)));
  }

  const sends = await Promise.all(jobs);
  for (const send of sends) {
    if (send.isErr()) {
      recordSpanError(send.unwrapErr(), 'err-broadcast-reminder-send-failed');
      logger.error('[broadcast-reminder]: Failed to broadcast reminder', send.unwrapErr());
    }
  }

  await removeReminders(remindersData);

  logger.info(`[broadcast-reminder]: Reminders fan out complete. Jobs: ${jobs.length}`);
  return 0;
};

const broadcastReminder = async () => {
  const env = loadEnv();
  logger.info('BROADCASTING REMINDERS');

  const result = await tracer.startActiveSpan('broadcastReminder', async (span) => {
    const op = await Result.safe(handleBroadcast(span, env.TOKEN));
    span.end();
    return op;
  });

  const exitCode = result.unwrapOr(1);
  await shutdownTelemetry();
  process.exit(exitCode);
};

void broadcastReminder();
