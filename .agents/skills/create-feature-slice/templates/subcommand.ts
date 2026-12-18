// Router at src/command-group/command.ts: imports each subcommand module (see subcommand-module.ts)
import { InteractionContextType, MessageFlags, SlashCommandBuilder } from 'discord.js';

import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import subcommand1 from './subcommand1';
import subcommand2 from './subcommand2';

const data = new SlashCommandBuilder()
  .setName('command-group')
  .setDescription('Description for the command group')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand(subcommand1.data)
  .addSubcommand(subcommand2.data);

const subcommands = [subcommand1, subcommand2];

// Exported by name so tests can call it directly; the registry uses the default export
export const execute: SlashCommandHandler = async (interaction) => {
  const requestedSubcommand = interaction.options.getSubcommand(true);
  const subcommand = subcommands.find((cmd) => cmd.data.name === requestedSubcommand);
  if (!subcommand) {
    await interaction.reply({ content: 'Unknown subcommand.', flags: MessageFlags.Ephemeral });
    return;
  }
  await subcommand.execute(interaction);
};

const command: SlashCommand = { data, execute };

export default command;
