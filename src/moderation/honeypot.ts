import type { Message } from 'discord.js';
import { Result } from 'oxide.ts';

import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { listHoneypotSettings } from './utils';

const honeypotChannels = new Map<string, string>();

export const getHoneypotChannelId = (guildId: string): string | undefined => {
  return honeypotChannels.get(guildId);
};

export const setHoneypotChannelId = (guildId: string, channelId: string): void => {
  honeypotChannels.set(guildId, channelId);
};

export const loadHoneypotChannels = async (): Promise<number> => {
  const settings = await listHoneypotSettings();

  for (const setting of settings) {
    if (setting.honeypotChannel) {
      honeypotChannels.set(setting.guildId, setting.honeypotChannel);
    }
  }

  return honeypotChannels.size;
};

const BAN_DELETE_WINDOW_SECONDS = 3600;

export const handleHoneypotTrigger = async (message: Message<true>): Promise<void> => {
  const { guild, author, member } = message;

  if (!member) {
    return;
  }

  if (author.id === message.client.user?.id) {
    return;
  }

  logger.info(`[honeypot]: User ${author.username} (${author.id}) triggered honeypot in guild ${guild.name}`);

  const result = await Result.safe(
    guild.members.ban(author.id, {
      deleteMessageSeconds: BAN_DELETE_WINDOW_SECONDS,
      reason: 'autoban - spambot',
    })
  );

  setSpanAttributes({
    'bot.honeypot.user_id': author.id,
    'bot.honeypot.timestamp': Date.now(),
  });

  if (result.isOk()) {
    logger.info(`[honeypot]: Banned ${author.username} from guild ${guild.name}`);
  } else {
    recordSpanError(result.unwrapErr(), 'err-honeypot-ban-failed');
    logger.error(`[honeypot]: Failed to ban ${author.username}`, result.unwrapErr());
  }
};
