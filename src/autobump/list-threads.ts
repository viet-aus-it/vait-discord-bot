import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { listThreadsByGuild } from './utils';

const data = new SlashCommandSubcommandBuilder().setName('list').setDescription('Show list of autobump threads');

const buildThreadList = (threadIds: string[]) => {
  const startText = 'Here is the threads to be autobumped in this server:\n';
  return threadIds.reduce((body, id) => {
    return `${body}- <#${id}>\n`;
  }, startText);
};

export const execute: SlashCommandHandler = async (interaction) => {
  const guildId = interaction.guildId!;
  const threads = await Result.safe(listThreadsByGuild(guildId));
  logger.info(`[list-autobump-threads]: Listing autobump threads for guild ${guildId}`);

  if (threads.isErr()) {
    recordSpanError(threads.unwrapErr(), 'err-autobump-list-failed');
    setSpanAttributes({ 'bot.autobump.success': false, 'bot.autobump.reason': 'list-failed' });
    logger.error(`[list-autobump-threads]: Cannot get list of threads from the database for guild ${guildId}`, threads.unwrapErr());
    await interaction.reply({
      content: "ERROR: Cannot get list of threads from the database, maybe the server threads aren't setup yet?",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const data = threads.unwrap();
  setSpanAttributes({ 'bot.autobump.thread_count': data.length });
  if (data.length === 0) {
    logger.info(`[list-autobump-threads]: No threads have been setup for autobumping in guild ${guildId}`);
    setSpanAttributes({ 'bot.autobump.success': false, 'bot.autobump.reason': 'empty' });
    await interaction.reply({ content: 'ERROR: No threads have been setup for autobumping in this server', flags: MessageFlags.Ephemeral });
    return;
  }

  logger.info(`[list-autobump-threads]: Found autobump threads for guild ${guildId}`);
  setSpanAttributes({ 'bot.autobump.success': true });
  const body = buildThreadList(data);
  await interaction.reply(body);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
