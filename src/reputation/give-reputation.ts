import { type Message, MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { getOrCreateUser } from '../member/utils';
import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { updateRep } from './utils';

const plusRep = async (fromUserId: string, toUserId: string) => {
  const author = await getOrCreateUser(fromUserId);
  const user = await getOrCreateUser(toUserId);
  return updateRep({
    fromUserId: author.id,
    toUserId: user.id,
    adjustment: { reputation: { increment: 1 } },
  });
};

export const thankUserInMessage = async (msg: Message<true>) => {
  const { author, channel, mentions } = msg;
  if (author.bot) return; // return if author is a Discord bot

  // Filter out bot users
  const mentionedUsers = mentions.users.filter((user) => !user.bot && user.id !== author.id);
  if (mentionedUsers.size < 1) return;

  const giver = msg.guild?.members.cache.get(author.id);
  const message = await mentionedUsers.reduce(
    async (accumulator, discordUser) => {
      const isAuthor = discordUser.id === author.id;
      if (isAuthor) {
        await msg.reply('You cannot give rep to yourself');
        return accumulator;
      }

      const previous = await accumulator;
      const updatedUser = await plusRep(author.id, discordUser.id);
      const receiver = msg.guild?.members.cache.get(discordUser.id);
      const message = `${receiver?.displayName} → ${updatedUser.reputation} reps`;
      return `${previous}\n${message}`;
    },
    Promise.resolve(`${giver?.displayName} gave 1 rep to the following users:`)
  );

  setSpanAttributes({ 'bot.rep.actor_user_id': author.id, 'bot.rep.mention_count': mentionedUsers.size });
  logger.info(`[thank-user-in-message]: ${message}`);
  await channel.send(message);
};

const data = new SlashCommandSubcommandBuilder()
  .setName('give')
  .setDescription('Give a rep to another user')
  .addUserOption((option) => option.setName('user').setDescription('A user to give rep to').setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const author = interaction.member!.user;
  const discordUser = interaction.options.getUser('user', true);

  const isAuthor = author.id === discordUser.id;
  if (isAuthor || discordUser.bot) {
    await interaction.reply({ content: 'You cannot give rep to a bot or yourself', flags: MessageFlags.Ephemeral });
    return;
  }

  const op = await Result.safe(plusRep(author.id, discordUser.id));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-rep-give-failed');
    setSpanAttributes({ 'bot.rep.success': false, 'bot.rep.reason': 'give-failed' });
    logger.error('[give-rep-slash-cmd]: Error while giving reputation', op.unwrapErr());
    await interaction.reply({ content: 'Cannot give reputation. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const updatedUser = op.unwrap();
  setSpanAttributes({
    'bot.rep.success': true,
    'bot.rep.actor_user_id': author.id,
    'bot.rep.target_user_id': discordUser.id,
    'bot.rep.new_value': updatedUser.reputation,
  });
  const receiver = interaction.guild?.members.cache.get(discordUser.id);
  const giver = interaction.guild?.members.cache.get(author.id);
  const message = `${giver?.displayName} gave 1 rep to ${receiver?.displayName}.\n${receiver?.displayName} → ${updatedUser.reputation} reps`;
  logger.info(`[give-rep-slash-cmd]: ${message}`);
  await interaction.reply(message);
};

const subcommand: Subcommand = {
  data,
  execute,
};

export default subcommand;
