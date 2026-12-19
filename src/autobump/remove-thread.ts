import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { removeAutobumpThread } from './utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('remove')
  .setDescription('Remove thread from autobump list')
  .addChannelOption((option) => option.setName('thread').setDescription('thread not to be auto-bumped').setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const guildId = interaction.guildId!;
  const thread = interaction.options.getChannel('thread', true);
  logger.info(`[remove-autobump-thread]: Removing thread ${thread.id} from autobump list for guild ${guildId}`);

  setSpanAttributes({ 'bot.autobump.thread_id': thread.id });
  const op = await Result.safe(removeAutobumpThread(guildId, thread.id));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-autobump-remove-failed');
    setSpanAttributes({ 'bot.autobump.success': false, 'bot.autobump.reason': 'remove-failed' });
    logger.error(`[remove-autobump-thread]: Cannot remove thread ${thread.id} from autobump list for guild ${guildId}`, op.unwrapErr());
    await interaction.reply({
      content: `ERROR: Cannot remove thread id <#${thread.id}> from the bump list for this server. Please try again.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  logger.info(`[remove-autobump-thread]: Successfully removed thread ${thread.id} from autobump list for guild ${guildId}`);
  setSpanAttributes({ 'bot.autobump.success': true });
  await interaction.reply(`Successfully saved setting. Thread <#${thread.id}> will not be bumped.`);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
