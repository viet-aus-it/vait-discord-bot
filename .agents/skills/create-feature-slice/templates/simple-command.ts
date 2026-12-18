// src/command-name/command.ts
import { InteractionContextType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError } from '../shared/telemetry/tracer';

const data = new SlashCommandBuilder()
  .setName('command-name')
  .setDescription('What this command does')
  .setContexts(InteractionContextType.Guild)
  .addStringOption((option) => option.setName('option-name').setDescription('Description of the option').setRequired(true));

// Exported by name so tests can call it directly; the registry uses the default export
export const execute: SlashCommandHandler = async (interaction) => {
  const optionValue = interaction.options.getString('option-name', true);

  const op = await Result.safe(someOperation(optionValue));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-command-name-action-failed');
    logger.error('[command-name]: Error message', op.unwrapErr());
    await interaction.reply({ content: 'Something went wrong.', flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.reply(`Response: ${optionValue}`);
};

const command: SlashCommand = { data, execute };

export default command;
