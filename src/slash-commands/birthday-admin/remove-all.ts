import { SlashCommandSubcommandBuilder } from 'discord.js';
import type { ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { logger } from '../../utils/logger';
import { recordSpanError, setSpanAttributes } from '../../utils/tracer';
import { removeBirthdays } from '../birthday/utils';
import { confirm } from './confirm';

const data = new SlashCommandSubcommandBuilder().setName('remove-all').setDescription('Remove all birthday registrations');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  const button = await confirm(interaction, 'Remove all birthday registrations from this server?');
  if (!button) return;
  try {
    const removed = await removeBirthdays(guild.id);
    await button.editReply(`Removed ${removed} birthday registration(s).`);
    setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.removed_count': removed });
    autoDismiss(button, 5_000);
  } catch (error) {
    recordSpanError(error, 'err-birthday-admin-failed');
    setSpanAttributes({ 'bot.birthday.success': false });
    logger.error('[birthday]: Bulk removal failed', {
      adminId: interaction.user.id,
      guildId: guild.id,
      error,
      stack: error instanceof Error ? error.stack : undefined,
    });
    await button.editReply('Could not complete the birthday admin command. Please try again.');
  }
}

export default { data, execute };
