import { SlashCommandSubcommandBuilder, MessageFlags } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { setSpanAttributes } from '../../utils/tracer';
import type { SlashCommandHandler, Subcommand } from '../builder';
import { removeBirthdays } from './utils';

const data = new SlashCommandSubcommandBuilder().setName('remove').setDescription('Remove your birthday');

export const execute: SlashCommandHandler = async (interaction) => {
  const guildId = interaction.guildId!;
  const { id } = interaction.user;

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const removed = await removeBirthdays(guildId, id);
  await interaction.editReply(removed ? 'Birthday removed.' : 'You have not registered a birthday.');

  setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.removed_count': removed });
  if (removed) autoDismiss(interaction, 5_000);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
