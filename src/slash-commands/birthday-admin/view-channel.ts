import { SlashCommandSubcommandBuilder } from 'discord.js';
import type { ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { setSpanAttributes } from '../../utils/tracer';
import { getBirthdayChannel } from '../server-settings/utils';

const data = new SlashCommandSubcommandBuilder().setName('view-channel').setDescription('View the announcement channel');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  const channelId = await getBirthdayChannel(guild.id);
  await interaction.editReply(channelId ? `Announcement channel: <#${channelId}>.` : 'Announcements are disabled.');
  setSpanAttributes({ 'bot.birthday.success': true });
  autoDismiss(interaction, 30_000);
}

export default { data, execute };
