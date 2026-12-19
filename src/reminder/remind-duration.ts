import { addSeconds, getUnixTime } from 'date-fns';
import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';
import parseDuration from 'parse-duration';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { saveReminder } from './utils';

export const data = new SlashCommandSubcommandBuilder()
  .setName('in')
  .setDescription('Set reminder in ... minute/hours/days from now.')
  .addStringOption((option) => option.setName('duration').setDescription('The time from now you wanted to be reminded. e.g. 1hour 20minutes').setRequired(true))
  .addStringOption((option) => option.setName('message').setDescription('The message to get reminded for').setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const { user } = interaction.member!;
  const guildId = interaction.guildId!;
  const message = interaction.options.getString('message', true);
  const duration = interaction.options.getString('duration', true);
  const parsedDuration = parseDuration(duration, 'second');
  if (!parsedDuration) {
    await interaction.reply({ content: 'Invalid duration. Please specify a duration to get reminded.', flags: MessageFlags.Ephemeral });
    return;
  }

  const unixTimestamp = getUnixTime(addSeconds(new Date(), parsedDuration));
  const op = await Result.safe(
    saveReminder({
      userId: user.id,
      guildId,
      message,
      timestamp: unixTimestamp,
    })
  );

  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-reminder-in-failed');
    setSpanAttributes({ 'bot.reminder.success': false, 'bot.reminder.reason': 'create-failed' });
    logger.error('[reminder-in]: Error while saving reminder', op.unwrapErr());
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
