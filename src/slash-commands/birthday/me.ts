import { SlashCommandSubcommandBuilder, MessageFlags } from 'discord.js';
import type { ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { setSpanAttributes } from '../../utils/tracer';
import { getBirthday, describeBirthday } from './utils';

const data = new SlashCommandSubcommandBuilder().setName('me').setDescription('View your birthday');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guildId = interaction.guildId!;
  const { id } = interaction.user;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const row = await getBirthday(guildId, id);
  await interaction.editReply(row ? describeBirthday(row) : 'You have not registered a birthday.');
  setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.registration_exists': Boolean(row) });
  autoDismiss(interaction, 30_000);
}

export default { data, execute };
