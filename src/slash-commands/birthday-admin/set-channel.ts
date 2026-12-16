import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { ChannelType } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { announcementChannel } from '../birthday/announcements';
import { saveSettings } from '../birthday/utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('set-channel')
  .setDescription('Set the announcement channel')
  .addChannelOption((o) => o.setName('channel').setDescription('Announcement channel').addChannelTypes(ChannelType.GuildText).setRequired(true));

export async function execute(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  const selected = interaction.options.getChannel('channel', true);
  if (selected.type !== ChannelType.GuildText || ('guildId' in selected && selected.guildId !== guild.id) || !(await announcementChannel(guild, selected.id))) {
    await interaction.editReply('Choose a server text channel where the bot can view, send messages and embed links.');
    autoDismiss(interaction, 15_000);
    return;
  }
  await saveSettings(guild.id, { birthdayChannel: selected.id });
  await interaction.editReply({ content: `Announcement channel set to <#${selected.id}>.`, allowedMentions: { parse: [] } });
  autoDismiss(interaction, 5_000);
}

export default { data, execute };
