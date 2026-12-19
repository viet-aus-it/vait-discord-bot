import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { getOrCreateUser } from '../member/utils';
import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';

const data = new SlashCommandSubcommandBuilder().setName('check').setDescription('Check your current rep');

export const execute: SlashCommandHandler = async (interaction) => {
  const discordUser = interaction.member!.user;
  logger.info(`[reputation]: ${discordUser.username} is checking their reputation`);
  const op = await Result.safe(getOrCreateUser(discordUser.id));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-rep-check-failed');
    setSpanAttributes({ 'bot.rep.success': false, 'bot.rep.reason': 'check-failed' });
    logger.error('[reputation]: Error while checking reputation', op.unwrapErr());
    await interaction.reply({ content: 'Cannot check reputation. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const user = op.unwrap();
  setSpanAttributes({ 'bot.rep.success': true, 'bot.rep.actor_user_id': discordUser.id, 'bot.rep.value': user.reputation });
  await interaction.reply(`<@${discordUser.id}>: ${user.reputation} Rep`);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
