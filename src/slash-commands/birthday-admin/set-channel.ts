import { SlashCommandSubcommandBuilder, ChannelType } from 'discord.js';

import { setBirthdayChannel } from '../../server-settings/utils';
import { autoDismiss } from '../../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../../shared/discord/slash-command';
import { setSpanAttributes } from '../../shared/telemetry/tracer';
import { announcementChannel } from '../birthday/announcements';

const data = new SlashCommandSubcommandBuilder()
  .setName('set-channel')
  .setDescription('Set the announcement channel')
  .addChannelOption((o) => o.setName('channel').setDescription('Announcement channel').addChannelTypes(ChannelType.GuildText).setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const guild = interaction.guild!;

  const selected = interaction.options.getChannel('channel', true);

  if (selected.type !== ChannelType.GuildText || ('guildId' in selected && selected.guildId !== guild.id) || !(await announcementChannel(guild, selected.id))) {
    await interaction.editReply('Choose a server text channel where the bot can view, send messages and embed links.');

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.skip_reason': 'invalid_channel' });
    autoDismiss(interaction, 15_000);
    return;
  }

  await setBirthdayChannel(guild.id, selected.id);
  await interaction.editReply({ content: `Announcement channel set to <#${selected.id}>.`, allowedMentions: { parse: [] } });

  setSpanAttributes({ 'bot.birthday.success': true });
  autoDismiss(interaction, 5_000);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
