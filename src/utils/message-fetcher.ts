import type { TextBasedChannel } from 'discord.js';

export async function fetchLastMessageBeforeId(channel: TextBasedChannel | null, id: string) {
  if (!channel) {
    throw new Error('Cannot fetch previous messages');
  }

  const lastMessages = await channel.messages.fetch({ limit: 1, before: id });
  const messageRightBefore = lastMessages.first();
  if (!messageRightBefore) {
    throw new Error('Cannot fetch previous messages');
  }

  return messageRightBefore;
}
