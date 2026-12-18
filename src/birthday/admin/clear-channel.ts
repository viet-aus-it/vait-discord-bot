import { SlashCommandSubcommandBuilder } from 'discord.js';

import { setBirthdayChannel } from '../../server-settings/repository';
import { autoDismiss } from '../../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../../shared/discord/slash-command';
import { setSpanAttributes } from '../../shared/telemetry/tracer';

const data = new SlashCommandSubcommandBuilder().setName('clear-channel').setDescription('Disable birthday announcements');

export const execute: SlashCommandHandler = async (interaction) => {
  const guild = interaction.guild!;

  await setBirthdayChannel(guild.id, null);
  await interaction.editReply('Birthday announcements disabled.');

  setSpanAttributes({ 'bot.birthday.success': true });
  autoDismiss(interaction, 5_000);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
