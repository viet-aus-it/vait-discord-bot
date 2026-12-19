import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { ReminderSelect } from '../shared/db/schema/schema';
import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { getUserReminders } from './utils';

export const data = new SlashCommandSubcommandBuilder().setName('list').setDescription('Get a list of your reminders');

const formatReminders = (reminders: ReminderSelect[]) => {
  const reminderList = reminders.reduce((accum, reminder) => {
    return `${accum}\nid: ${reminder.id}\nmessage: ${reminder.message}\non: <t:${reminder.onTimestamp}>\n`;
  }, '');
  return `${reminderList}`;
};

export const execute: SlashCommandHandler = async (interaction) => {
  const { user } = interaction.member!;
  const guildId = interaction.guildId!;
  const op = await Result.safe(getUserReminders(user.id, guildId));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-reminder-list-failed');
    setSpanAttributes({ 'bot.reminder.success': false, 'bot.reminder.reason': 'list-failed' });
    logger.error('[reminder-list]: Error while retrieving reminders', op.unwrapErr());
    await interaction.reply({ content: 'There is some error retrieving your reminders. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const data = op.unwrap();
  setSpanAttributes({ 'bot.reminder.success': true, 'bot.reminder.count': data.length });
  if (data.length === 0) {
    await interaction.reply("You currently don't have any reminder set up.");
    return;
  }

  await interaction.reply(`Here are your reminders:\n${formatReminders(data)}`);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
