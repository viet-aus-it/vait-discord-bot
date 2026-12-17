import { SlashCommandSubcommandBuilder } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { sydney } from '../../utils/date';
import { setSpanAttributes } from '../../utils/tracer';
import { listBirthdays, upcomingDate } from '../birthday/utils';
import type { SlashCommandHandler, Subcommand } from '../builder';
import { getBirthdayAnnouncementSettings } from '../server-settings/utils';

const data = new SlashCommandSubcommandBuilder().setName('stats').setDescription('View birthday statistics and settings');

export const execute: SlashCommandHandler = async (interaction) => {
  const guild = interaction.guild!;

  const settings = await getBirthdayAnnouncementSettings(guild.id);
  const today = sydney(new Date()).date;
  const rows = await listBirthdays(guild.id);
  const dates = rows.map((row) => upcomingDate(row, today));
  const upcomingCount = dates.filter(Boolean).length;

  await interaction.editReply(
    [
      `Registrations: ${rows.length}`,
      `Upcoming (30 days): ${upcomingCount}`,
      `Today: ${dates.filter((date) => date === today).length}`,
      `Age visibility enabled: ${rows.filter((row) => row.showAge).length}`,
      `Announcements: ${settings?.birthdayChannel ? `enabled in <#${settings.birthdayChannel}>` : 'disabled'}`,
      `Last processed date: ${settings?.birthdayProcessedDate ?? 'Never'}`,
    ].join('\n')
  );

  setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.registration_count': rows.length, 'bot.birthday.upcoming_count': upcomingCount });
  autoDismiss(interaction, 60_000);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
