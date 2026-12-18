import { SlashCommandSubcommandBuilder } from 'discord.js';

import { autoDismiss } from '../../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../../shared/discord/slash-command';
import { setSpanAttributes } from '../../shared/telemetry/tracer';
import { removeBirthdays } from '../birthday/utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('remove')
  .setDescription('Remove a birthday registration')
  .addUserOption((o) => o.setName('user').setDescription('Registration owner').setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const guild = interaction.guild!;

  const removed = await removeBirthdays(guild.id, interaction.options.getUser('user', true).id);
  await interaction.editReply(removed ? 'Birthday registration removed.' : 'No birthday registration found.');

  setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.removed_count': removed });
  if (removed) autoDismiss(interaction, 5_000);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
