import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { removeReminder } from './utils';

export const data = new SlashCommandSubcommandBuilder()
  .setName('delete')
  .setDescription('Delete a reminder')
  .addStringOption((option) => option.setName('id').setDescription('Reminder ID. This must be provided').setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const { user } = interaction.member!;
  const guildId = interaction.guildId!;
  const reminderId = interaction.options.getString('id', true);
  setSpanAttributes({ 'bot.reminder.id': reminderId });

  const op = await Result.safe(
    removeReminder({
      userId: user.id,
      guildId,
      reminderId,
    })
  );
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-reminder-delete-failed');
    setSpanAttributes({ 'bot.reminder.success': false, 'bot.reminder.reason': 'delete-failed' });
    logger.error('[reminder-delete]: Error while deleting reminder', op.unwrapErr());
    await interaction.reply({ content: `Cannot delete reminder id ${reminderId}. Please try again later.`, flags: MessageFlags.Ephemeral });
    return;
  }

  setSpanAttributes({ 'bot.reminder.success': true });
  await interaction.reply(`Reminder ${reminderId} has been deleted.`);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
