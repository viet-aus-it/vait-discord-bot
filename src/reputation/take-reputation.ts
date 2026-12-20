import { type GuildMember, MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { ensureUsers } from '../member/utils';
import { isAdmin, isModerator } from '../shared/discord/permission';
import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { takeRep } from './utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('take')
  .setDescription('ADMIN COMMAND. Take a rep from a user')
  .addUserOption((option) => option.setName('user').setDescription('A user to take rep from').setRequired(true));

const takeRepFromUser = async (authorId: string, targetId: string) => {
  await ensureUsers([authorId, targetId]);
  return takeRep(authorId, targetId);
};

export const execute: SlashCommandHandler = async (interaction) => {
  const guildMember = interaction.member as GuildMember;
  if (!isAdmin(guildMember) && !isModerator(guildMember)) {
    logger.info(`[take-reputation]: ${guildMember.user.tag} doesn't have enough permission to run this command.`);
    await interaction.reply({ content: "You don't have enough permission to run this command.", flags: MessageFlags.Ephemeral });
    return;
  }

  const author = interaction.member!.user;
  const discordUser = interaction.options.getUser('user', true);
  logger.info(`[take-reputation]: ${guildMember.user.tag} is taking 1 rep from ${discordUser.tag}`);

  const op = await Result.safe(takeRepFromUser(author.id, discordUser.id));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-rep-take-failed');
    logger.error('[take-reputation]: Error while taking reputation', op.unwrapErr());
    await interaction.reply({ content: 'Cannot take reputation. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const updatedUser = op.unwrap();
  if (!updatedUser) {
    await interaction.reply(`<@${discordUser.id}> currently has 0 rep`);
    return;
  }

  setSpanAttributes({ 'bot.rep.actor_user_id': author.id, 'bot.rep.target_user_id': discordUser.id, 'bot.rep.new_value': updatedUser.reputation });
  const taken = interaction.guild?.members.cache.get(discordUser.id);
  const taker = interaction.guild?.members.cache.get(author.id);

  await interaction.reply(`${taker?.displayName} took 1 rep from ${taken?.displayName}.\n${taken?.displayName} → ${updatedUser.reputation} reps`);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
