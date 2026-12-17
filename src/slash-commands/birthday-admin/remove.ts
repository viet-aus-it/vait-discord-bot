import { SlashCommandSubcommandBuilder } from 'discord.js';
import type { ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { setSpanAttributes } from '../../utils/tracer';
import { removeBirthdays } from '../birthday/utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('remove')
  .setDescription('Remove a birthday registration')
  .addUserOption((o) => o.setName('user').setDescription('Registration owner').setRequired(true));

export async function execute(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  const removed = await removeBirthdays(guild.id, interaction.options.getUser('user', true).id);
  await interaction.editReply(removed ? 'Birthday registration removed.' : 'No birthday registration found.');
  setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.removed_count': removed });
  if (removed) autoDismiss(interaction, 5_000);
}

export default { data, execute };
