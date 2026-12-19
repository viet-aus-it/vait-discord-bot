import { InteractionContextType, MessageFlags, SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { Result } from 'oxide.ts';

import { autoDismiss } from '../../shared/discord/auto-dismiss';
import { isAdmin } from '../../shared/discord/permission';
import type { SlashCommand, SlashCommandHandler } from '../../shared/discord/slash-command';
import { logger } from '../../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../../shared/telemetry/tracer';
import clearChannelCommand from './clear-channel';
import previewCommand from './preview';
import removeCommand from './remove';
import removeAllCommand from './remove-all';
import runCommand from './run';
import setChannelCommand from './set-channel';
import statsCommand from './stats';
import viewChannelCommand from './view-channel';

const data = new SlashCommandBuilder()
  .setName('birthday-admin')
  .setDescription('Administer server birthdays')
  .setContexts(InteractionContextType.Guild)
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addSubcommand(setChannelCommand.data)
  .addSubcommand(viewChannelCommand.data)
  .addSubcommand(clearChannelCommand.data)
  .addSubcommand(removeCommand.data)
  .addSubcommand(removeAllCommand.data)
  .addSubcommand(statsCommand.data)
  .addSubcommand(previewCommand.data)
  .addSubcommand(runCommand.data);

const subcommands = [setChannelCommand, viewChannelCommand, clearChannelCommand, removeCommand, removeAllCommand, statsCommand, previewCommand, runCommand];

export const handle: SlashCommandHandler = async (interaction) => {
  if (!interaction.guild || !isAdmin(interaction.inCachedGuild() ? interaction.member : null)) {
    await interaction.reply({ content: 'Administrator permission is required in this server.', flags: MessageFlags.Ephemeral });

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.skip_reason': 'permission_denied' });
    autoDismiss(interaction, 10_000);
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const subcommand = subcommands.find(({ data }) => data.name === interaction.options.getSubcommand(true));
  await subcommand?.execute(interaction);
};

export const execute: SlashCommandHandler = async (interaction) => {
  const result = await Result.safe(handle(interaction));
  if (result.isErr()) {
    const error = result.unwrapErr();
    recordSpanError(error, 'err-birthday-admin-failed');

    logger.error('[birthday]: Admin command failed', {
      adminId: interaction.user.id,
      guildId: interaction.guildId,
      error,
      stack: error instanceof Error ? error.stack : undefined,
    });

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.reason': 'admin-command-failed' });

    if (interaction.deferred) await interaction.editReply('Could not complete the birthday admin command. Please try again.');
    else if (!interaction.replied)
      await interaction.reply({ content: 'Could not complete the birthday admin command. Please try again.', flags: MessageFlags.Ephemeral });
  }
};

const command: SlashCommand = {
  data,
  execute,
};

export default command;
