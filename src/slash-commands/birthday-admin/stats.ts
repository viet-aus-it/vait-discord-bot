import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { listBirthdays, settingsFor, sydney, upcomingDate } from '../birthday/utils';

const data = new SlashCommandSubcommandBuilder().setName('stats').setDescription('View birthday statistics and settings');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  const settings = await settingsFor(guild.id);
  const today = sydney(new Date()).date;
  const rows = await listBirthdays(guild.id);
  const dates = rows.map((row) => upcomingDate(row, today));
  await interaction.editReply(
    [
      `Registrations: ${rows.length}`,
      `Upcoming (30 days): ${dates.filter(Boolean).length}`,
      `Today: ${dates.filter((date) => date === today).length}`,
      `Age visibility enabled: ${rows.filter((row) => row.showAge).length}`,
      `Announcements: ${settings?.birthdayChannel ? `enabled in <#${settings.birthdayChannel}>` : 'disabled'}`,
      'Schedule: 09:00 Australia/Sydney',
      `Last processed date: ${settings?.birthdayProcessedDate ?? 'Never'}`,
    ].join('\n')
  );
  autoDismiss(interaction, 60_000);
}

export default { data, execute };
