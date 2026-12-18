// src/feature-name/command.ts (or context-menu.ts when the slice also has a slash command)
import { ApplicationCommandType, ContextMenuCommandBuilder, InteractionContextType, MessageFlags } from 'discord.js';

import type { ContextMenuCommand, ContextMenuCommandInteractionHandler } from '../shared/discord/context-menu-command';

const data = new ContextMenuCommandBuilder().setName('Command Name').setType(ApplicationCommandType.Message).setContexts(InteractionContextType.Guild);

// Exported by name so tests can call it directly; the registry uses the default export
export const execute: ContextMenuCommandInteractionHandler = async (interaction) => {
  await interaction.reply({ content: 'Response', flags: MessageFlags.Ephemeral });
};

const command: ContextMenuCommand = { data, execute };

export default command;
