import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction, type ButtonInteraction } from 'discord.js';
import { Result } from 'oxide.ts';

import { autoDismiss } from '../../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../../shared/discord/slash-command';
import { logger } from '../../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../../shared/telemetry/tracer';
import { processBirthdayGuild } from '../announcements';
import { confirm } from './confirm';

const data = new SlashCommandSubcommandBuilder()
  .setName('run')
  .setDescription('Run today’s birthday announcements')
  .addBooleanOption((o) => o.setName('force').setDescription('Allow resending today’s announcement'));

export const execute: SlashCommandHandler = async (interaction) => {
  const guild = interaction.guild!;
  const force = interaction.options.getBoolean('force') ?? false;

  setSpanAttributes({ 'bot.birthday.mode': force ? 'force' : 'manual' });

  let response: ChatInputCommandInteraction | ButtonInteraction = interaction;

  if (force) {
    const button = await confirm(interaction, 'Resend today’s announcement? Birthday members may receive another notification.');
    if (!button) return;
    response = button;
  }

  const execution = { adminId: interaction.user.id, guildId: guild.id, force, time: new Date().toISOString() };

  const result = await Result.safe(
    (async () => {
      const outcome = await processBirthdayGuild(guild, force);
      logger.info('[birthday]: Manual run', { ...execution, outcome });
      await response.editReply(outcome);
    })()
  );
  if (result.isErr()) {
    const error = result.unwrapErr();
    recordSpanError(error, 'err-birthday-admin-failed');

    logger.error('[birthday]: Manual run failed', { ...execution, error, stack: error instanceof Error ? error.stack : undefined });

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.reason': 'run-failed' });

    await response.editReply('Could not complete the birthday admin command. Please try again.');
  }

  if (result.isOk()) setSpanAttributes({ 'bot.birthday.success': true });

  autoDismiss(response, 15_000);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
