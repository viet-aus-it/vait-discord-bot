import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { MessageFlags } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { sydney, listBirthdays, upcomingDate, isCurrentMember } from './utils';

const data = new SlashCommandSubcommandBuilder().setName('upcoming').setDescription('View birthdays in the next 30 days');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guildId = interaction.guildId!;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const today = sydney(new Date()).date;
  const guild = interaction.guild ?? (await interaction.client.guilds.fetch(guildId));
  const groups = new Map<string, string[]>();
  for (const row of await listBirthdays(guildId)) {
    const date = upcomingDate(row, today);
    if (date && (await isCurrentMember(guild, row.userId))) {
      const mentions = groups.get(date) ?? [];
      mentions.push(`<@${row.userId}>`);
      groups.set(date, mentions);
    }
  }
  const lines = [...groups.keys()].sort().flatMap((date) => [`**${date}**`, ...groups.get(date)!]);
  const pages = ['Upcoming birthdays'];
  for (const line of lines) {
    const index = pages.length - 1;
    if (pages[index].length + line.length + 1 > 2000) pages.push(line);
    else pages[index] += `\n${line}`;
  }
  const allowedMentions = { parse: [] as [] };
  await interaction.editReply({ content: lines.length ? pages[0] : 'No upcoming birthdays.', allowedMentions });
  autoDismiss(interaction, 60_000);
  for (const content of pages.slice(1)) {
    const followUp = await interaction.followUp({ content, allowedMentions, flags: MessageFlags.Ephemeral });
    autoDismiss(interaction, 60_000, followUp.id);
  }
}

export default { data, execute };
