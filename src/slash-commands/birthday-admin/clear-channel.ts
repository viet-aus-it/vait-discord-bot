import { SlashCommandSubcommandBuilder } from 'discord.js';
import type { ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { setSpanAttributes } from '../../utils/tracer';
import { setBirthdayChannel } from '../server-settings/utils';

const data = new SlashCommandSubcommandBuilder().setName('clear-channel').setDescription('Disable birthday announcements');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  await setBirthdayChannel(guild.id, null);
  await interaction.editReply('Birthday announcements disabled.');
  setSpanAttributes({ 'bot.birthday.success': true });
  autoDismiss(interaction, 5_000);
}

export default { data, execute };
