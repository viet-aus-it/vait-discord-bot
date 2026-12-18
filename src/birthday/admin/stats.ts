import { SlashCommandSubcommandBuilder } from 'discord.js';

import { getBirthdayAnnouncementSettings } from '../../server-settings/repository';
import { autoDismiss } from '../../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../../shared/discord/slash-command';
import { sydney } from '../../shared/lib/date';
import { setSpanAttributes } from '../../shared/telemetry/tracer';
import { upcomingDate } from '../dates';
import { listBirthdays } from '../repository';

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
