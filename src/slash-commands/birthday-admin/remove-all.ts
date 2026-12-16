import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { birthdayError, removeBirthdays } from '../birthday/utils';
import { confirm } from './confirm';

const data = new SlashCommandSubcommandBuilder().setName('remove-all').setDescription('Remove all birthday registrations');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  const button = await confirm(interaction, 'Remove all birthday registrations from this server?');
  if (!button) return;
  try {
    await button.editReply(`Removed ${await removeBirthdays(guild.id)} birthday registration(s).`);
    autoDismiss(button, 5_000);
  } catch {
    birthdayError('admin');
    await button.editReply('Could not complete the birthday admin command. Please try again.');
  }
}

export default { data, execute };
