import { RESTJSONErrorCodes, DiscordAPIError, type Guild } from 'discord.js';
import { and, eq } from 'drizzle-orm';

import { getDbClient } from '../../clients/db';
import { birthday, serverChannelsSettings } from '../../clients/db/schema/schema';
import { logger } from '../../utils/logger';
import { recordSpanError } from '../../utils/tracer';
import { getOrCreateUser } from '../reputation/utils';

export const sydney = (now: Date) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Sydney',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (name: string) => parts.find(({ type }) => type === name)!.value;
  return { date: [part('year'), part('month'), part('day')].join('-'), time: [part('hour'), part('minute'), part('second')].join(':') };
};

export const months = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat('en-AU', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, index, 1))
);

const leap = (year: number) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
const monthLength = (month: number, year: number) => (month === 2 ? (leap(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31);

export function parseBirthday(dayText: string, monthText: string, yearText: string, showAge: boolean, today: string) {
  const day = Number(dayText);
  const month = Number(monthText);
  const birthYear = yearText === '' ? null : Number(yearText);
  if (!/^\d{1,2}$/.test(dayText) || day < 1 || day > 31 || !Number.isInteger(month) || month < 1 || month > 12) {
    return 'Enter a day from 1 to 31 and select a month.';
  }
  if (birthYear !== null && (!/^\d{4}$/.test(yearText) || birthYear < 1)) return 'Enter a valid four-digit birth year.';
  if (day > monthLength(month, birthYear ?? 2000)) return 'Enter a valid calendar date.';
  if (showAge && birthYear === null) return 'Enter a birth year to display your age, or select No.';
  const date = [yearText, monthText.padStart(2, '0'), dayText.padStart(2, '0')].join('-');
  if (birthYear !== null && date > today) return 'Your birthday cannot be in the future.';
  return { day, month, birthYear, showAge };
}

type Birthday = typeof birthday.$inferSelect;
export const describeBirthday = ({ day, month, birthYear, showAge }: Birthday) =>
  `${day} ${months[month - 1]}${birthYear === null ? '' : ` ${String(birthYear).padStart(4, '0')}`}. Display age: ${showAge ? 'Yes' : 'No'}.`;

export const getBirthday = (guildId: string, userId: string) => getDbClient().query.birthday.findFirst({ where: { guildId, userId } });
export const listBirthdays = (guildId: string) => getDbClient().query.birthday.findMany({ where: { guildId }, orderBy: { userId: 'asc' } });
export async function saveBirthday(guildId: string, userId: string, data: Pick<Birthday, 'day' | 'month' | 'birthYear' | 'showAge'>) {
  await getOrCreateUser(userId);
  const [row] = await getDbClient()
    .insert(birthday)
    .values({ guildId, userId, ...data })
    .onConflictDoUpdate({ target: [birthday.guildId, birthday.userId], set: { ...data, updatedAt: new Date() } })
    .returning();
  return row;
}
export async function removeBirthdays(guildId: string, userId?: string) {
  const rows = await getDbClient()
    .delete(birthday)
    .where(and(eq(birthday.guildId, guildId), userId ? eq(birthday.userId, userId) : undefined))
    .returning({ userId: birthday.userId });
  return rows.length;
}
export const settingsFor = (guildId: string) => getDbClient().query.serverChannelsSettings.findFirst({ where: { guildId } });
export async function saveSettings(
  guildId: string,
  changes: Pick<Partial<typeof serverChannelsSettings.$inferInsert>, 'birthdayChannel' | 'birthdayLanguage'>
) {
  await getDbClient()
    .insert(serverChannelsSettings)
    .values({ guildId, ...changes })
    .onConflictDoUpdate({ target: serverChannelsSettings.guildId, set: changes });
}

export function celebrationDate(row: Pick<Birthday, 'day' | 'month'>, year: number) {
  const day = row.month === 2 && row.day === 29 && !leap(year) ? 28 : row.day;
  return [String(year).padStart(4, '0'), String(row.month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

export function upcomingDate(row: Pick<Birthday, 'day' | 'month'>, today: string) {
  const year = Number(today.slice(0, 4));
  const thisYear = celebrationDate(row, year);
  const next = thisYear < today ? celebrationDate(row, year + 1) : thisYear;
  const limit = new Date(today);
  limit.setUTCDate(limit.getUTCDate() + 30);
  return next <= limit.toISOString().slice(0, 10) ? next : null;
}

export async function isCurrentMember(guild: Guild, userId: string) {
  try {
    await guild.members.fetch({ user: userId, force: true });
    return true;
  } catch (error) {
    if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMember) return false;
    throw error;
  }
}

export function birthdayError(action: string) {
  const error = new Error('Birthday operation failed');
  recordSpanError(error, `err-birthday-${action}-failed`);
  logger.error(`[birthday]: ${action} failed`);
}
