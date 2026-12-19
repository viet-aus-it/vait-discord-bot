import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { isAdmin } from '../shared/discord/permission';
import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { resetThreadReputation } from './utils';

const data = new SlashCommandSubcommandBuilder().setName('reset-thread').setDescription('Admin only. Let members give reputation again in the current thread');

export const execute: SlashCommandHandler = async (interaction) => {
  const { channel, user } = interaction;
  const thread = channel?.isThread() ? channel : null;
  setSpanAttributes({
    'bot.rep.actor_user_id': user.id,
    'bot.rep.thread_id': thread?.id,
    'bot.rep.deleted_count': 0,
    'bot.rep.success': false,
  });

  if (!isAdmin(interaction.inCachedGuild() ? interaction.member : null)) {
    await interaction.reply({ content: 'Administrator permission is required in this server.', flags: MessageFlags.Ephemeral });
    return;
  }
  if (!thread) {
    await interaction.reply({ content: 'This command can only be used inside a thread.', flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const result = await Result.safe(resetThreadReputation(thread.id));
  if (result.isErr()) {
    const error = result.unwrapErr();
    recordSpanError(error, 'err-rep-reset-thread-failed');
    logger.error('[reset-thread-rep-slash-cmd]: Error while resetting thread reputation eligibility', error);
    await interaction.editReply('Unable to reset thread reputation eligibility. Please try again later.');
    return;
  }

  const deleted = result.unwrap();
  setSpanAttributes({ 'bot.rep.deleted_count': deleted, 'bot.rep.success': true });
  const label = deleted === 1 ? 'allowance' : 'allowances';
  await interaction.editReply(`Reset ${deleted} thread reputation ${label}. Previous awards still count.`);
};

const subcommand: Subcommand = { data, execute };

export default subcommand;
