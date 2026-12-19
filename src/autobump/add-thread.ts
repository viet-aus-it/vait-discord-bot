import { ChannelType, MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { addAutobumpThread } from './utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('add')
  .setDescription('Add thread to autobump list')
  .addChannelOption((option) => option.setName('thread').setDescription('thread to be auto-bumped').setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const guildId = interaction.guildId!;
  const thread = interaction.options.getChannel('thread', true);
  logger.info(`[add-autobump-thread]: Adding thread ${thread.id} to autobump list for guild ${guildId}`);

  const isThread = thread.type === ChannelType.PublicThread || thread.type === ChannelType.PrivateThread;
  if (!isThread) {
    logger.warn(`[add-autobump-thread]: The channel ${thread.id} of ${guildId} is not a thread.`);
    setSpanAttributes({ 'bot.autobump.success': false, 'bot.autobump.reason': 'not-a-thread' });
    await interaction.reply({ content: `ERROR: The channel <#${thread.id}> is not a thread.`, flags: MessageFlags.Ephemeral });
    return;
  }

  setSpanAttributes({ 'bot.autobump.thread_id': thread.id });
  const op = await Result.safe(addAutobumpThread(guildId, thread.id));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-autobump-add-failed');
    setSpanAttributes({ 'bot.autobump.success': false, 'bot.autobump.reason': 'save-failed' });
    logger.error(`[add-autobump-thread]: Cannot save thread ${thread.id} to be autobumped for guild ${guildId}`, op.unwrapErr());
    await interaction.reply({ content: 'ERROR: Cannot save this thread to be autobumped for this server. Please try again.', flags: MessageFlags.Ephemeral });
    return;
  }

  logger.info(`[add-autobump-thread]: Successfully saved thread ${thread.id} to be autobumped for guild ${guildId}`);
  setSpanAttributes({ 'bot.autobump.success': true });
  await interaction.reply(`Successfully saved setting. Thread <#${thread.id}> will be autobumped.`);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
