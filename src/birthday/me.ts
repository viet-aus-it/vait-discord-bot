import { SlashCommandSubcommandBuilder, MessageFlags } from 'discord.js';

import { autoDismiss } from '../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { setSpanAttributes } from '../shared/telemetry/tracer';
import { describeBirthday } from './dates';
import { getBirthday } from './repository';

const data = new SlashCommandSubcommandBuilder().setName('me').setDescription('View your birthday');

export const execute: SlashCommandHandler = async (interaction) => {
  const guildId = interaction.guildId!;
  const { id } = interaction.user;

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const row = await getBirthday(guildId, id);
  await interaction.editReply(row ? describeBirthday(row) : 'You have not registered a birthday.');

  setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.registration_exists': Boolean(row) });
  autoDismiss(interaction, 30_000);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
