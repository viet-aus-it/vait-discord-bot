import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { type ButtonInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { logger } from '../../utils/logger';
import { recordSpanError, setSpanAttributes } from '../../utils/tracer';
import { processBirthdayGuild } from '../birthday/announcements';
import { confirm } from './confirm';

const data = new SlashCommandSubcommandBuilder()
  .setName('run')
  .setDescription('Run today’s birthday announcements')
  .addBooleanOption((o) => o.setName('force').setDescription('Allow resending today’s announcement'));

export async function execute(interaction: ChatInputCommandInteraction) {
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
  try {
    const outcome = await processBirthdayGuild(guild, force ? 'force' : 'manual');
    logger.info('[birthday]: Manual run', { ...execution, outcome });
    await response.editReply(outcome);
    autoDismiss(response, 15_000);
  } catch (error) {
    recordSpanError(error, 'err-birthday-admin-failed');
    setSpanAttributes({ 'bot.birthday.success': false });
    logger.error('[birthday]: Manual run failed', { ...execution, error, stack: error instanceof Error ? error.stack : undefined });
    await response.editReply('Could not complete the birthday admin command. Please try again.');
    autoDismiss(response, 15_000);
  }
}

export default { data, execute };
