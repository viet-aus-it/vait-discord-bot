// One file per subcommand, e.g. src/command-group/subcommand1.ts
import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError } from '../shared/telemetry/tracer';

const data = new SlashCommandSubcommandBuilder()
  .setName('subcommand1')
  .setDescription('What this subcommand does')
  .addStringOption((option) => option.setName('option-name').setDescription('Description of the option').setRequired(true));

// Exported so the subcommand's test can import `{ execute }`; the router uses the default export
export const execute: SlashCommandHandler = async (interaction) => {
  const optionValue = interaction.options.getString('option-name', true);

  const op = await Result.safe(someOperation(optionValue));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-command-group-subcommand1-failed');
    logger.error('[command-group]: Error message', op.unwrapErr());
    await interaction.reply({ content: 'Something went wrong.', flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.reply(`Response: ${optionValue}`);
};

const command: Subcommand = { data, execute };
export default command;
