import { ChannelType, PermissionFlagsBits, type Guild, type MessageCreateOptions } from 'discord.js';
import { eq } from 'drizzle-orm';
import { Client } from 'pg';

import { getDbClient } from '../../clients/db';
import { serverChannelsSettings } from '../../clients/db/schema/schema';
import { logger } from '../../utils/logger';
import { setSpanAttributes } from '../../utils/tracer';
import { celebrationDate, isCurrentMember, listBirthdays, settingsFor, sydney } from './utils';

export async function announcementChannel(guild: Guild, id: string | null | undefined) {
  if (!id) return null;
  const channel = await guild.channels.fetch(id);
  if (!channel || channel.guildId !== guild.id || channel.type !== ChannelType.GuildText || !guild.members.me) return null;
  return channel.permissionsFor(guild.members.me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])
    ? channel
    : null;
}

export function announcementPayloads(members: { userId: string; age?: number }[], date: string, language: 'en' | 'vi', preview = false) {
  const vi = language === 'vi';
  const footer = new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-AU', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(date));
  const payloads: Pick<MessageCreateOptions, 'content' | 'embeds' | 'allowedMentions'>[] = [];
  let mentions: string[] = [];
  let ids: string[] = [];
  let lines: string[] = [];
  const flush = () => {
    const single = lines.length === 1;
    payloads.push({
      content: `🎉 ${mentions.join(' ')}`,
      embeds: [
        {
          title: vi
            ? single
              ? '🎂 Chúc mừng sinh nhật bạn!'
              : '🎂 Chúc mừng sinh nhật mọi người!'
            : single
              ? '🎂 Happy Birthday!'
              : '🎂 Happy Birthday everyone!',
          description: [
            vi ? 'Hôm nay chúng ta cùng chúc mừng sinh nhật:' : single ? 'Today we’re celebrating:' : 'Today we’re celebrating the birthdays of:',
            '',
            ...lines,
            '',
            vi ? 'Chúc bạn luôn vui vẻ, mạnh khoẻ và có thật nhiều bánh! 🥳' : 'Wishing you happiness, good health and plenty of cake! 🥳',
            '',
            vi ? 'Thân mến từ cộng đồng VAIT. ❤️' : 'Best wishes from the VAIT community. ❤️',
          ].join('\n'),
          color: 0xffa45b,
          footer: { text: `🎁 VAIT Birthday Celebration • ${footer}` },
        },
      ],
      allowedMentions: { parse: [] as [], users: preview ? [] : ids },
    });
    mentions = [];
    ids = [];
    lines = [];
  };
  for (const [index, member] of members.entries()) {
    const mention = preview ? `Sample member ${index + 1}` : `<@${member.userId}>`;
    const line = `🎈 ${mention}${member.age === undefined ? '' : vi ? ` • Tròn ${member.age} tuổi!` : ` • Turning ${member.age}!`}`;
    if (ids.length && (mentions.join(' ').length + mention.length + 4 > 2000 || lines.join('\n').length + line.length + 300 > 4096 || ids.length === 100))
      flush();
    mentions.push(mention);
    ids.push(member.userId);
    lines.push(line);
  }
  if (ids.length) flush();
  return payloads;
}

export async function processBirthdayGuild(guild: Guild, mode: 'scheduled' | 'manual' | 'force', now = new Date()) {
  const { date, time } = sydney(now);
  if (mode === 'scheduled' && time < '09:00:00') return 'It is before 09:00 in Sydney.';
  const db = getDbClient();
  const client = new Client(db.$client.options);
  await client.connect();
  let locked = false;
  try {
    const { rows } = await client.query<{ locked: boolean }>('select pg_try_advisory_lock(934216, hashtext($1)) as locked', [guild.id]);
    locked = rows[0].locked;
    if (!locked) {
      logger.info('[birthday]: Concurrent run skipped', { guildId: guild.id });
      return 'Birthday announcements are already running.';
    }
    const settings = await settingsFor(guild.id);
    if (!settings?.birthdayChannel) return 'Birthday announcements are disabled.';
    if (mode !== 'force' && settings.birthdayProcessedDate === date) {
      logger.info('[birthday]: Date already processed', { guildId: guild.id });
      return 'Today’s birthdays were already processed.';
    }
    const channel = await announcementChannel(guild, settings.birthdayChannel);
    if (!channel) {
      logger.warn('[birthday]: Invalid announcement channel', { guildId: guild.id, channelId: settings.birthdayChannel });
      return 'The announcement channel is unavailable or the bot lacks permissions.';
    }
    const year = Number(date.slice(0, 4));
    const members: { userId: string; age?: number }[] = [];
    for (const row of await listBirthdays(guild.id)) {
      if (celebrationDate(row, year) !== date) continue;
      if (!(await isCurrentMember(guild, row.userId))) continue;
      members.push({ userId: row.userId, age: row.showAge && row.birthYear !== null ? year - row.birthYear : undefined });
    }
    setSpanAttributes({ 'bot.birthday.eligible_count': members.length, 'discord.guild.id': guild.id, 'discord.channel.id': channel.id });
    for (const payload of announcementPayloads(members, date, settings.birthdayLanguage)) {
      if (sydney(new Date()).date !== date) return 'The Sydney date changed before delivery completed.';
      await channel.send(payload);
    }
    await db.update(serverChannelsSettings).set({ birthdayProcessedDate: date }).where(eq(serverChannelsSettings.guildId, guild.id));
    logger.info('[birthday]: Date processed', { guildId: guild.id, channelId: channel.id, count: members.length });
    return members.length ? `Announced ${members.length} birthday(s).` : 'No eligible birthdays today.';
  } finally {
    try {
      if (locked) await client.query('select pg_advisory_unlock(934216, hashtext($1))', [guild.id]);
    } finally {
      await client.end();
    }
  }
}
