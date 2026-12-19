import { MessageFlags, SlashCommandSubcommandBuilder, type Snowflake, type ThreadChannel } from 'discord.js';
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
      if (!user) throw new Error('Thread member response is missing user details');
      if (!user.bot) recipients.add(id);
    }
    if (page.size < THREAD_MEMBER_PAGE_SIZE) return recipients;
    if (next === after) throw new Error('Thread member pagination did not advance');
    after = next;
  }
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
  const result = await Result.safe(
    (async () => {
      const recipients = await fetchRecipients(channel, user.id);
      setSpanAttributes({ 'bot.rep.recipient_count': recipients.size });
      if (!recipients.size) return 'There are no eligible members in this thread.';

      const awarded = await awardThreadReputation(channel.id, user.id, recipients);
      setSpanAttributes({ 'bot.rep.success': awarded, 'bot.rep.already_awarded': !awarded });
      if (!awarded) return 'You have already given reputation in this thread.';

      const giver = interaction.guild?.members.cache.get(user.id)?.displayName ?? user.displayName;
      const memberLabel = recipients.size === 1 ? 'member' : 'members';
      // Resolve the ephemeral defer first so Discord creates a separate public follow-up.
      await interaction.editReply('Reputation awarded.');
      await interaction.followUp({ content: `${giver} gave 1 rep to ${recipients.size} thread ${memberLabel}.`, allowedMentions: { parse: [] } });
    })()
  );
  if (result.isErr()) {
    recordSpanError(result.unwrapErr(), 'err-rep-give-thread-failed');
    logger.error('[give-thread-rep-slash-cmd]: Error while processing thread reputation', result.unwrapErr());
    await interaction.editReply(FAILURE_MESSAGE);
    return;
  }

  const errorMessage = result.unwrap();
  if (errorMessage) await interaction.editReply(errorMessage);
};

const subcommand: Subcommand = { data, execute };

export default subcommand;
