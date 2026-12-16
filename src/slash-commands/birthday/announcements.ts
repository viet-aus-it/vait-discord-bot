import { ChannelType, PermissionFlagsBits, type Guild, type MessageCreateOptions } from 'discord.js';
import { eq } from 'drizzle-orm';

import { getDbClient } from '../../clients/db';
import { serverChannelsSettings } from '../../clients/db/schema/schema';
import { sydney } from '../../utils/date';
import { logger } from '../../utils/logger';
import { setSpanAttributes } from '../../utils/tracer';
import { getServerChannelSettings } from '../server-settings/utils';
import { celebrationDate, getCurrentMemberIds, listBirthdays } from './utils';

export async function announcementChannel(guild: Guild, id: string | null | undefined) {
  if (!id) return null;
  const channel = await guild.channels.fetch(id);
  if (!channel || channel.guildId !== guild.id || channel.type !== ChannelType.GuildText || !guild.members.me) return null;
  return channel.permissionsFor(guild.members.me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])
    ? channel
    : null;
}

export function announcementPayloads(members: { userId: string; age?: number }[], date: string, preview = false) {
  const footer = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(date));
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
          title: single ? '🎂 Happy Birthday!' : '🎂 Happy Birthday everyone!',
          description: [
            single ? 'Today we’re celebrating:' : 'Today we’re celebrating the birthdays of:',
            '',
            ...lines,
            '',
            'Wishing you happiness, good health and plenty of cake! 🥳',
            '',
            'Best wishes from the VAIT community. ❤️',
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
    const line = `🎈 ${mention}${member.age === undefined ? '' : ` • Turning ${member.age}!`}`;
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
  if (mode === 'scheduled' && time < '09:00:00') {
    setSpanAttributes({ 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'before_schedule' });
    return 'It is before 09:00 in Sydney.';
  }
  const settings = await getServerChannelSettings(guild.id);
  if (!settings?.birthdayChannel) {
    setSpanAttributes({ 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'disabled' });
    return 'Birthday announcements are disabled.';
  }
  if (mode !== 'force' && settings.birthdayProcessedDate === date) {
    logger.info('[birthday]: Date already processed', { guildId: guild.id });
    setSpanAttributes({ 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'already_processed' });
    return 'Today’s birthdays were already processed.';
  }
  const channel = await announcementChannel(guild, settings.birthdayChannel);
  if (!channel) {
    logger.warn('[birthday]: Invalid announcement channel', { guildId: guild.id, channelId: settings.birthdayChannel });
    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'invalid_channel' });
    return 'The announcement channel is unavailable or the bot lacks permissions.';
  }
  const year = Number(date.slice(0, 4));
  const candidates = (await listBirthdays(guild.id)).filter((row) => celebrationDate(row, year) === date);
  const current = await getCurrentMemberIds(
    guild,
    candidates.map(({ userId }) => userId)
  );
  const members = candidates
    .filter(({ userId }) => current.has(userId))
    .map(({ userId, showAge, birthYear }) => ({
      userId,
      age: showAge && birthYear !== null ? year - birthYear : undefined,
    }));
  setSpanAttributes({ 'bot.birthday.eligible_count': members.length, 'bot.birthday.announcement_channel_id': channel.id });
  for (const payload of announcementPayloads(members, date)) {
    if (sydney(new Date()).date !== date) {
      setSpanAttributes({ 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'date_changed' });
      return 'The Sydney date changed before delivery completed.';
    }
    await channel.send(payload);
  }
  await getDbClient().update(serverChannelsSettings).set({ birthdayProcessedDate: date }).where(eq(serverChannelsSettings.guildId, guild.id));
  setSpanAttributes({ 'bot.birthday.success': true });
  logger.info('[birthday]: Date processed', { guildId: guild.id, channelId: channel.id, count: members.length });
  return members.length ? `Announced ${members.length} birthday(s).` : 'No eligible birthdays today.';
}
