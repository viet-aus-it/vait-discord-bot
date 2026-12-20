import { type Message, MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { giveRepToUsers } from './utils';

export const thankUserInMessage = async (msg: Message<true>) => {
  const { author, channel, mentions } = msg;
  if (author.bot) return; // return if author is a Discord bot

  // Filter out bot users
  const mentionedUsers = mentions.users.filter((user) => !user.bot && user.id !== author.id);
  if (mentionedUsers.size < 1) return;

  const giver = msg.guild?.members.cache.get(author.id);
  const updatedUsers = await giveRepToUsers(author.id, [...mentionedUsers.keys()]);
  const reputations = new Map(updatedUsers.map(({ id, reputation }) => [id, reputation]));
  const lines = [...mentionedUsers.values()].map((discordUser) => {
    const receiver = msg.guild?.members.cache.get(discordUser.id);
    return `${receiver?.displayName} → ${reputations.get(discordUser.id)} reps`;
  });
  const message = [`${giver?.displayName} gave 1 rep to the following users:`, ...lines].join('\n');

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

  const op = await Result.safe(giveRepToUsers(author.id, [discordUser.id]));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-rep-give-failed');
    logger.error('[give-rep-slash-cmd]: Error while giving reputation', op.unwrapErr());
    await interaction.reply({ content: 'Cannot give reputation. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const [updatedUser] = op.unwrap();
  setSpanAttributes({ 'bot.rep.actor_user_id': author.id, 'bot.rep.target_user_id': discordUser.id, 'bot.rep.new_value': updatedUser.reputation });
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
