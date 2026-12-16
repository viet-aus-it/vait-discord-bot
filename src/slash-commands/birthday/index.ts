import { InteractionContextType, MessageFlags, SlashCommandBuilder } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { setSpanAttributes } from '../../utils/tracer';
import type { SlashCommand } from '../builder';
import meCommand from './me';
import removeCommand from './remove';
import setCommand from './set';
import upcomingCommand from './upcoming';
import { birthdayError } from './utils';

const data = new SlashCommandBuilder()
  .setName('birthday')
  .setDescription('Manage or view server birthdays')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand(setCommand.data)
  .addSubcommand(meCommand.data)
  .addSubcommand(removeCommand.data)
  .addSubcommand(upcomingCommand.data);

const subcommands = [setCommand, meCommand, removeCommand, upcomingCommand];

export const execute: SlashCommand['execute'] = async (interaction) => {
  try {
    if (!interaction.guildId) {
      await interaction.reply({ content: 'Use this command in a server.', flags: MessageFlags.Ephemeral });
      setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.skip_reason': 'guild_required' });
      autoDismiss(interaction, 15_000);
      return;
    }
    const subcommand = subcommands.find(({ data }) => data.name === interaction.options.getSubcommand(true));
    await subcommand?.execute(interaction);
  } catch {
    birthdayError('command');
    if (interaction.deferred) await interaction.editReply('Could not complete the birthday command. Please try again.');
    else if (!interaction.replied)
      await interaction.reply({ content: 'Could not complete the birthday command. Please try again.', flags: MessageFlags.Ephemeral });
  }
};

export default { data, execute } satisfies SlashCommand;
