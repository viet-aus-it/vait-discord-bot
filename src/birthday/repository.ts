import { RESTJSONErrorCodes, DiscordAPIError } from 'discord.js';
import type { Guild } from 'discord.js';
import { and, eq } from 'drizzle-orm';
import { Result } from 'oxide.ts';

import { getOrCreateUser } from '../member/repository';
import { getDbClient } from '../shared/db';
import { birthday } from '../shared/db/schema/schema';

type Birthday = typeof birthday.$inferSelect;

export const getBirthday = (guildId: string, userId: string) => getDbClient().query.birthday.findFirst({ where: { guildId, userId } });
export const listBirthdays = (guildId: string) => getDbClient().query.birthday.findMany({ where: { guildId }, orderBy: { userId: 'asc' } });

export const saveBirthday = async (guildId: string, userId: string, data: Pick<Birthday, 'day' | 'month' | 'birthYear' | 'showAge'>) => {
  await getOrCreateUser(userId);

  const [row] = await getDbClient()
    .insert(birthday)
    .values({ guildId, userId, ...data })
    .onConflictDoUpdate({ target: [birthday.guildId, birthday.userId], set: { ...data, updatedAt: new Date() } })
    .returning();

  return row;
};

export const removeBirthdays = async (guildId: string, userId?: string) => {
  const rows = await getDbClient()
    .delete(birthday)
    .where(and(eq(birthday.guildId, guildId), userId ? eq(birthday.userId, userId) : undefined))
    .returning({ userId: birthday.userId });

  return rows.length;
};

const isCurrentMember = async (guild: Guild, userId: string) => {
  const result = await Result.safe(guild.members.fetch({ user: userId, force: true }));
  if (result.isOk()) return true;

  const error = result.unwrapErr();
  if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMember) return false;

  throw error;
};

export const getCurrentMemberIds = async (guild: Guild, userIds: string[]) => {
  const candidates = [...new Set(userIds)];

  const current = new Set<string>();

  for (let offset = 0; offset < candidates.length; offset += 100) {
    const batch = candidates.slice(offset, offset + 100);
    const members = await guild.members.fetch({ user: batch, withPresences: false });

    for (const id of batch) {
      // Discord.js returns the members without the Gateway chunk's not_found field.
      if (members.has(id) || (await isCurrentMember(guild, id))) current.add(id);
    }
  }

  return current;
};
