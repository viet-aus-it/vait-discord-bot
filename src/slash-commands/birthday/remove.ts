import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { MessageFlags } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { removeBirthdays } from './utils';

const data = new SlashCommandSubcommandBuilder().setName('remove').setDescription('Remove your birthday');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guildId = interaction.guildId!;
  const { id } = interaction.user;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const removed = await removeBirthdays(guildId, id);
  await interaction.editReply(removed ? 'Birthday removed.' : 'You have not registered a birthday.');
  if (removed) autoDismiss(interaction, 5_000);
}

export default { data, execute };
