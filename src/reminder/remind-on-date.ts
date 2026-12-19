import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { convertDateToEpoch } from '../shared/lib/date';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { saveReminder } from './utils';

export const data = new SlashCommandSubcommandBuilder()
  .setName('on')
  .setDescription('Set reminder on a specific date.')
  .addStringOption((option) => option.setName('date').setDescription('The date to get a reminder on. Follow this format: DD/MM/YYYY hh:mm').setRequired(true))
  .addStringOption((option) => option.setName('message').setDescription('The message to get reminded for').setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const { user } = interaction.member!;
  const guildId = interaction.guildId!;
  const message = interaction.options.getString('message', true);
  const dateString = interaction.options.getString('date', true);
  const unixTimestamp = convertDateToEpoch(dateString);

  const op = await Result.safe(
    saveReminder({
      userId: user.id,
      guildId,
      message,
      timestamp: unixTimestamp,
    })
  );
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-reminder-on-failed');
    setSpanAttributes({ 'bot.reminder.success': false, 'bot.reminder.reason': 'create-failed' });
    logger.error('[reminder-on]: Error while saving reminder', op.unwrapErr());
    await interaction.reply({ content: `Cannot save reminder for <@${user.id}>. Please try again later.`, flags: MessageFlags.Ephemeral });
    return;
  }

  setSpanAttributes({ 'bot.reminder.success': true, 'bot.reminder.target_timestamp': op.unwrap().onTimestamp });
  await interaction.reply(`New Reminder for <@${user.id}> set on <t:${op.unwrap().onTimestamp}> with the message: "${message}".`);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
