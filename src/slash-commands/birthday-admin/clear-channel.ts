import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { saveSettings } from '../birthday/utils';

const data = new SlashCommandSubcommandBuilder().setName('clear-channel').setDescription('Disable birthday announcements');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  await saveSettings(guild.id, { birthdayChannel: null });
  await interaction.editReply('Birthday announcements disabled.');
  autoDismiss(interaction, 5_000);
}

export default { data, execute };
