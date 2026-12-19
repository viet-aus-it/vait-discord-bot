import { SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { autoDismiss } from '../../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../../shared/discord/slash-command';
import { logger } from '../../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../../shared/telemetry/tracer';
import { removeBirthdays } from '../utils';
import { confirm } from './confirm';

const data = new SlashCommandSubcommandBuilder().setName('remove-all').setDescription('Remove all birthday registrations');

export const execute: SlashCommandHandler = async (interaction) => {
  const guild = interaction.guild!;

  const button = await confirm(interaction, 'Remove all birthday registrations from this server?');
  if (!button) return;

  const result = await Result.safe(removeBirthdays(guild.id));
  if (result.isErr()) {
    const error = result.unwrapErr();
    recordSpanError(error, 'err-birthday-admin-failed');

    logger.error('[birthday]: Bulk removal failed', {
      adminId: interaction.user.id,
      guildId: guild.id,
      error,
      stack: error instanceof Error ? error.stack : undefined,
    });

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.reason': 'remove-all-failed' });

    await button.editReply('Could not complete the birthday admin command. Please try again.');
    return;
  }

  const removed = result.unwrap();
  await button.editReply(`Removed ${removed} birthday registration(s).`);

  setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.removed_count': removed });
  autoDismiss(button, 5_000);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
