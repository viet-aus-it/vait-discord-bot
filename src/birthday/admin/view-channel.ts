import { SlashCommandSubcommandBuilder } from 'discord.js';

import { getBirthdayChannel } from '../../server-settings/repository';
import { autoDismiss } from '../../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../../shared/discord/slash-command';
import { setSpanAttributes } from '../../shared/telemetry/tracer';

const data = new SlashCommandSubcommandBuilder().setName('view-channel').setDescription('View the announcement channel');

export const execute: SlashCommandHandler = async (interaction) => {
  const guild = interaction.guild!;

  const channelId = await getBirthdayChannel(guild.id);
  await interaction.editReply(channelId ? `Announcement channel: <#${channelId}>.` : 'Announcements are disabled.');

  setSpanAttributes({ 'bot.birthday.success': true });
  autoDismiss(interaction, 30_000);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
