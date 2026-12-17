import type { TextBasedChannel } from 'discord.js';

export const fetchLastMessageBeforeId = async (channel: TextBasedChannel | null, id: string) => {
  if (!channel) {
    throw new Error('Cannot fetch previous messages');
  }

  const lastMessages = await channel.messages.fetch({ limit: 1, before: id });
  const messageRightBefore = lastMessages.first();
  if (!messageRightBefore) {
    throw new Error('Cannot fetch previous messages');
  }

  return messageRightBefore;
};
