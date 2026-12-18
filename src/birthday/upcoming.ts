import { SlashCommandSubcommandBuilder, MessageFlags } from 'discord.js';
import type { MessageMentionOptions } from 'discord.js';

import { autoDismiss } from '../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { sydney } from '../shared/lib/date';
import { setSpanAttributes } from '../shared/telemetry/tracer';
import { upcomingDate } from './dates';
import { listBirthdays, getCurrentMemberIds } from './repository';

const data = new SlashCommandSubcommandBuilder().setName('upcoming').setDescription('View birthdays in the next 30 days');

export const execute: SlashCommandHandler = async (interaction) => {
  const guildId = interaction.guildId!;

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const today = sydney(new Date()).date;
  const candidates = (await listBirthdays(guildId)).flatMap(({ userId, ...birthday }) => {
    const date = upcomingDate(birthday, today);
    return date ? [{ date, userId }] : [];
  });

  let count = 0;
  const groups = new Map<string, string[]>();
  if (candidates.length) {
    const guild = interaction.guild ?? (await interaction.client.guilds.fetch(guildId));

    const members = await getCurrentMemberIds(
      guild,
      candidates.map(({ userId }) => userId)
    );

    for (const { date, userId } of candidates) {
      if (!members.has(userId)) continue;
      const mentions = groups.get(date) ?? [];
      count++;
      mentions.push(`<@${userId}>`);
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

  const allowedMentions: MessageMentionOptions = { parse: [] };
  await interaction.editReply({
    content: lines.length ? pages[0] : 'No upcoming birthdays.',
    allowedMentions,
  });

  autoDismiss(interaction, 60_000);

  for (const content of pages.slice(1)) {
    const followUp = await interaction.followUp({
      content,
      allowedMentions,
      flags: MessageFlags.Ephemeral,
    });
    autoDismiss(interaction, 60_000, followUp.id);
  }

  setSpanAttributes({
    'bot.birthday.success': true,
    'bot.birthday.upcoming_count': count,
  });
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
