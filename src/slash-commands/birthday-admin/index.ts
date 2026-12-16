import { InteractionContextType, MessageFlags, SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { isAdmin } from '../../utils/permission';
import { setSpanAttributes } from '../../utils/tracer';
import { birthdayError } from '../birthday/utils';
import type { SlashCommand } from '../builder';
import clearChannelCommand from './clear-channel';
import removeCommand from './remove';
import removeAllCommand from './remove-all';
import runCommand from './run';
import setChannelCommand from './set-channel';
import statsCommand from './stats';
import testCommand from './test';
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
  .addSubcommand(testCommand.data)
  .addSubcommand(runCommand.data);

const subcommands = [setChannelCommand, viewChannelCommand, clearChannelCommand, removeCommand, removeAllCommand, statsCommand, testCommand, runCommand];

export const execute: SlashCommand['execute'] = async (interaction) => {
  try {
    if (
      !interaction.guild ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
      !isAdmin(interaction.inCachedGuild() ? interaction.member : null)
    ) {
      await interaction.reply({ content: 'Administrator permission is required in this server.', flags: MessageFlags.Ephemeral });
      setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.skip_reason': 'permission_denied' });
      autoDismiss(interaction, 10_000);
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const subcommand = subcommands.find(({ data }) => data.name === interaction.options.getSubcommand(true));
    await subcommand?.execute(interaction);
  } catch {
    birthdayError('admin');
    if (interaction.deferred) await interaction.editReply('Could not complete the birthday admin command. Please try again.');
    else if (!interaction.replied)
      await interaction.reply({ content: 'Could not complete the birthday admin command. Please try again.', flags: MessageFlags.Ephemeral });
  }
};

export default { data, execute } satisfies SlashCommand;
