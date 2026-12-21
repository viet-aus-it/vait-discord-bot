import { type ChatInputCommandInteraction, MessageFlags, SlashCommandSubcommandBuilder, type Snowflake, type ThreadChannel } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { awardThreadReputation } from './utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('give-thread')
  .setDescription('Give one reputation point to every eligible member of the current thread');

const THREAD_MEMBER_PAGE_SIZE = 100;
const FAILURE_MESSAGE = 'Unable to award reputation. Please try again later.';

const fetchRecipients = async (thread: ThreadChannel, actorId: string) => {
  const recipients = new Set<string>();
  let after: Snowflake | undefined;
  while (true) {
    const page = await thread.members.fetch({ withMember: true, cache: false, limit: THREAD_MEMBER_PAGE_SIZE, after });
    let next = after;
    for (const [id, member] of page) {
      if (!next || BigInt(id) > BigInt(next)) next = id;
      if (id === actorId) continue;
      const user = member.guildMember?.user;
      if (!user) {
        logger.warn('[give-thread-rep-slash-cmd]: Thread member response is missing user details', { threadId: thread.id, userId: id });
        continue;
      }
      if (!user.bot) recipients.add(id);
    }
    if (page.size < THREAD_MEMBER_PAGE_SIZE) return recipients;
    if (next === after) throw new Error('Thread member pagination did not advance');
    after = next;
  }
};

const processThreadAward = async (thread: ThreadChannel, actorId: string) => {
  const recipients = await fetchRecipients(thread, actorId);
  setSpanAttributes({ 'bot.rep.recipient_count': recipients.size });
  if (!recipients.size) return { message: 'There are no eligible members in this thread.' };

  const awarded = await awardThreadReputation(thread.id, actorId, recipients);
  setSpanAttributes({ 'bot.rep.success': awarded, 'bot.rep.already_awarded': !awarded });
  if (!awarded) return { message: 'You have already given reputation in this thread.' };

  return { recipientCount: recipients.size };
};

const notifyThreadAward = async (interaction: ChatInputCommandInteraction, recipientCount: number) => {
  const { guild, user } = interaction;
  const giver = guild?.members.cache.get(user.id)?.displayName ?? user.displayName;
  const memberLabel = recipientCount === 1 ? 'member' : 'members';
  // Resolve the ephemeral defer first so Discord creates a separate public follow-up.
  await interaction.editReply('Reputation awarded.');
  await interaction.followUp({ content: `${giver} gave 1 rep to ${recipientCount} thread ${memberLabel}.`, allowedMentions: { parse: [] } });
};

export const execute: SlashCommandHandler = async (interaction) => {
  const { channel, user } = interaction;
  setSpanAttributes({
    'bot.rep.actor_user_id': user.id,
    'bot.rep.recipient_count': 0,
    'bot.rep.success': false,
    'bot.rep.already_awarded': false,
  });
  if (!channel?.isThread()) {
    await interaction.reply({ content: 'This command can only be used inside a thread.', flags: MessageFlags.Ephemeral });
    return;
  }

  setSpanAttributes({ 'bot.rep.thread_id': channel.id });
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const result = await Result.safe(processThreadAward(channel, user.id));
  if (result.isErr()) {
    recordSpanError(result.unwrapErr(), 'err-rep-give-thread-failed');
    logger.error('[give-thread-rep-slash-cmd]: Error while processing thread reputation', result.unwrapErr());
    await interaction.editReply(FAILURE_MESSAGE);
    return;
  }

  const { message, recipientCount } = result.unwrap();
  if (message !== undefined) {
    await interaction.editReply(message);
    return;
  }

  const notification = await Result.safe(notifyThreadAward(interaction, recipientCount));
  if (notification.isErr()) {
    recordSpanError(notification.unwrapErr(), 'err-rep-give-thread-notification-failed');
    logger.error('[give-thread-rep-slash-cmd]: Error while notifying Discord of the committed award', notification.unwrapErr());
  }
};

const subcommand: Subcommand = { data, execute };

export default subcommand;
