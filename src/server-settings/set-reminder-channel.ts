import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { setReminderChannel } from './utils';

export const data = new SlashCommandSubcommandBuilder()
  .setName('reminder-channel')
  .setDescription('ADMIN COMMAND. Set channel to send reminder messages to.')
  .addChannelOption((option) => option.setName('channel').setDescription('channel to send reminder messages to').setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const guildId = interaction.guildId!;
  const channel = interaction.options.getChannel('channel', true);
  logger.info(`[set-reminder-channel]: ${interaction.member!.user.username} is setting reminder channel to ${channel.name}`);
  const op = await Result.safe(setReminderChannel(guildId, channel.id));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-settings-reminder-save-failed');
    setSpanAttributes({ 'bot.settings.success': false, 'bot.settings.reason': 'save-reminder' });
    logger.error(`[set-reminder-channel]: ${interaction.member!.user.username} failed to set reminder channel to ${channel.name}`, op.unwrapErr());
    await interaction.reply({ content: 'Cannot save this reminder channel for this server. Please try again.', flags: MessageFlags.Ephemeral });
    return;
  }

  const channelId = op.unwrap();
  setSpanAttributes({ 'bot.settings.success': true, 'bot.settings.type': 'reminder-channel', 'bot.settings.channel_id': channelId });
  logger.info(`[set-reminder-channel]: ${interaction.member!.user.username} successfully set reminder channel to ${channel.name}`);
  await interaction.reply(`Successfully saved setting. Reminders will be broadcasted in <#${channelId}>`);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
