import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { setSpanAttributes } from '../../utils/tracer';
import { getServerChannelSettings } from '../server-settings/utils';

const data = new SlashCommandSubcommandBuilder().setName('view-channel').setDescription('View the announcement channel');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  const settings = await getServerChannelSettings(guild.id);
  await interaction.editReply(settings?.birthdayChannel ? `Announcement channel: <#${settings.birthdayChannel}>.` : 'Announcements are disabled.');
  setSpanAttributes({ 'bot.birthday.success': true });
  autoDismiss(interaction, 30_000);
}

export default { data, execute };
