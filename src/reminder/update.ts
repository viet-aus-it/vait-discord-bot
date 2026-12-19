import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { convertDateToEpoch } from '../shared/lib/date';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { updateReminder } from './utils';

export const data = new SlashCommandSubcommandBuilder()
  .setName('update')
  .setDescription('Update a reminder')
  .addStringOption((option) => option.setName('id').setDescription('Reminder ID. This must be provided.').setRequired(true))
  .addStringOption((option) => option.setName('date').setDescription('The date to get a reminder on. Follow this format: DD/MM/YYYY hh:mm').setRequired(false))
  .addStringOption((option) => option.setName('message').setDescription('The message to get reminded for').setRequired(false));

export const execute: SlashCommandHandler = async (interaction) => {
  const { user } = interaction.member!;
  const guildId = interaction.guildId!;
  const reminderId = interaction.options.getString('id', true);
  setSpanAttributes({ 'bot.reminder.id': reminderId });
  const message = interaction.options.getString('message');
  const dateString = interaction.options.getString('date');
  if (!message && !dateString) {
    await interaction.reply({ content: 'Nothing to update. Skipping...', flags: MessageFlags.Ephemeral });
    return;
  }

  const op = await Result.safe(
    updateReminder({
      userId: user.id,
      guildId,
      reminderId,
      message: message ?? undefined,
      timestamp: dateString ? convertDateToEpoch(dateString) : undefined,
    })
  );
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-reminder-update-failed');
    setSpanAttributes({ 'bot.reminder.success': false, 'bot.reminder.reason': 'update-failed' });
    logger.error('[reminder-update]: Error while updating reminder', op.unwrapErr());
    await interaction.reply({
      content: `Cannot update reminder for <@${user.id}> and reminder id ${reminderId}. Please try again later.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  setSpanAttributes({ 'bot.reminder.success': true });
  await interaction.reply(`Reminder ${reminderId} has been updated to remind on <t:${op.unwrap().onTimestamp}> with the message: "${message}".`);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
