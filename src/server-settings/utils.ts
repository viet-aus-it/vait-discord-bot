import { eq, inArray } from 'drizzle-orm';

import { getDbClient } from '../shared/db';
import { serverChannelsSettings } from '../shared/db/schema/schema';

export const getBirthdayAnnouncementSettings = (guildId: string) =>
  getDbClient().query.serverChannelsSettings.findFirst({
    where: { guildId },
    columns: { birthdayChannel: true, birthdayProcessedDate: true },
  });

export const getBirthdayChannel = async (guildId: string) => (await getBirthdayAnnouncementSettings(guildId))?.birthdayChannel ?? null;

export const setBirthdayProcessedDate = (guildId: string, birthdayProcessedDate: string) =>
  getDbClient().update(serverChannelsSettings).set({ birthdayProcessedDate }).where(eq(serverChannelsSettings.guildId, guildId));

export const setBirthdayChannel = async (guildId: string, birthdayChannel: string | null) => {
  await getDbClient()
    .insert(serverChannelsSettings)
    .values({ guildId, birthdayChannel })
    .onConflictDoUpdate({ target: serverChannelsSettings.guildId, set: { birthdayChannel } });
};

export const listBirthdayAnnouncementGuilds = async () =>
  getDbClient().query.serverChannelsSettings.findMany({
    where: { birthdayChannel: { isNotNull: true } },
    columns: { guildId: true },
  });

export const setReminderChannel = async (guildId: string, channelId: string) => {
  const db = getDbClient();
  const [settings] = await db
    .insert(serverChannelsSettings)
    .values({ guildId, reminderChannel: channelId })
    .onConflictDoUpdate({
      target: serverChannelsSettings.guildId,
      set: { reminderChannel: channelId },
    })
    .returning();

  return settings.reminderChannel as string;
};

export const getReminderChannels = async (guildIds: string[]) => {
  const db = getDbClient();
  const rows = await db
    .select({ guildId: serverChannelsSettings.guildId, reminderChannel: serverChannelsSettings.reminderChannel })
    .from(serverChannelsSettings)
    .where(inArray(serverChannelsSettings.guildId, guildIds));

  return new Map(rows.map(({ guildId, reminderChannel }) => [guildId, reminderChannel]));
};

export const setAocSettings = async (guildId: string, aocKey: string, aocLeaderboardId: string) => {
  const db = getDbClient();
  const rows = await db
    .insert(serverChannelsSettings)
    .values({ guildId, aocKey, aocLeaderboardId })
    .onConflictDoUpdate({
      target: serverChannelsSettings.guildId,
      set: { aocKey, aocLeaderboardId },
    })
    .returning({ guildId: serverChannelsSettings.guildId, aocLeaderboardId: serverChannelsSettings.aocLeaderboardId });

  return rows[0];
};

export const setHoneypotChannel = async (guildId: string, channelId: string) => {
  const db = getDbClient();
  const [settings] = await db
    .insert(serverChannelsSettings)
    .values({ guildId, honeypotChannel: channelId })
    .onConflictDoUpdate({
      target: serverChannelsSettings.guildId,
      set: { honeypotChannel: channelId },
    })
    .returning();

  return settings.honeypotChannel as string;
};
