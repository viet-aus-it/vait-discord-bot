import { InteractionContextType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { autoDismiss } from '../shared/discord/auto-dismiss';
import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import meCommand from './me';
import removeCommand from './remove';
import setCommand from './set';
import upcomingCommand from './upcoming';

const data = new SlashCommandBuilder()
  .setName('birthday')
  .setDescription('Manage or view server birthdays')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand(setCommand.data)
  .addSubcommand(meCommand.data)
  .addSubcommand(removeCommand.data)
  .addSubcommand(upcomingCommand.data);

const subcommands = [setCommand, meCommand, removeCommand, upcomingCommand];

export const handle: SlashCommandHandler = async (interaction) => {
  if (!interaction.guildId) {
    await interaction.reply({ content: 'Use this command in a server.', flags: MessageFlags.Ephemeral });

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.skip_reason': 'guild-required' });
    autoDismiss(interaction, 15_000);
    return;
  }

  const subcommand = subcommands.find(({ data }) => data.name === interaction.options.getSubcommand(true));
  await subcommand?.execute(interaction);
};

export const execute: SlashCommandHandler = async (interaction) => {
  const result = await Result.safe(handle(interaction));
  if (result.isErr()) {
    const error = result.unwrapErr();
    recordSpanError(error, 'err-birthday-command-failed');

    logger.error('[birthday]: Command failed', {
      userId: interaction.user.id,
      guildId: interaction.guildId,
      error,
      stack: error instanceof Error ? error.stack : undefined,
    });

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.reason': 'command-failed' });

    if (interaction.deferred) await interaction.editReply('Could not complete the birthday command. Please try again.');
    else if (!interaction.replied)
      await interaction.reply({ content: 'Could not complete the birthday command. Please try again.', flags: MessageFlags.Ephemeral });
  }
};

const command: SlashCommand = {
  data,
  execute,
};

export default command;
