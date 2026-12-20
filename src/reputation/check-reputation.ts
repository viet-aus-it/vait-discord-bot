import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { getUserReputation } from './utils';

const data = new SlashCommandSubcommandBuilder().setName('check').setDescription('Check your current rep');

export const execute: SlashCommandHandler = async (interaction) => {
  const discordUser = interaction.member!.user;
  logger.info(`[reputation]: ${discordUser.username} is checking their reputation`);
  const op = await Result.safe(getUserReputation(discordUser.id));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-rep-check-failed');
    logger.error('[reputation]: Error while checking reputation', op.unwrapErr());
    await interaction.reply({ content: 'Cannot check reputation. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  // A member with no row has never received or been given rep, so zero is the correct answer without a write.
  const reputation = op.unwrap()?.reputation ?? 0;
  setSpanAttributes({ 'bot.rep.actor_user_id': discordUser.id, 'bot.rep.value': reputation });
  await interaction.reply(`<@${discordUser.id}>: ${reputation} Rep`);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
