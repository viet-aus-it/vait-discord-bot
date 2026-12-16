import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { MessageFlags } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { getBirthday, describeBirthday } from './utils';

const data = new SlashCommandSubcommandBuilder().setName('me').setDescription('View your birthday');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guildId = interaction.guildId!;
  const { id } = interaction.user;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const row = await getBirthday(guildId, id);
  await interaction.editReply(row ? describeBirthday(row) : 'You have not registered a birthday.');
  autoDismiss(interaction, 30_000);
}

export default { data, execute };
