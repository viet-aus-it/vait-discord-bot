import { eq } from 'drizzle-orm';

import { getDbClient } from '../../clients/db';
import { serverChannelsSettings } from '../../clients/db/schema/schema';

export function getBirthdayAnnouncementSettings(guildId: string) {
  return getDbClient().query.serverChannelsSettings.findFirst({
    where: { guildId },
    columns: { birthdayChannel: true, birthdayProcessedDate: true },
  });
}

export async function getBirthdayChannel(guildId: string) {
  return (await getBirthdayAnnouncementSettings(guildId))?.birthdayChannel ?? null;
}

export function setBirthdayProcessedDate(guildId: string, birthdayProcessedDate: string) {
  return getDbClient().update(serverChannelsSettings).set({ birthdayProcessedDate }).where(eq(serverChannelsSettings.guildId, guildId));
}

export async function setBirthdayChannel(guildId: string, birthdayChannel: string | null) {
  await getDbClient()
    .insert(serverChannelsSettings)
    .values({ guildId, birthdayChannel })
    .onConflictDoUpdate({ target: serverChannelsSettings.guildId, set: { birthdayChannel } });
}

export function listBirthdayAnnouncementGuilds() {
  return getDbClient().query.serverChannelsSettings.findMany({
    where: { birthdayChannel: { isNotNull: true } },
    columns: { guildId: true },
  });
}

export async function setReminderChannel(guildId: string, channelId: string) {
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
}

export async function getReminderChannel(guildId: string) {
  const db = getDbClient();
  const serverSettings = await db.query.serverChannelsSettings.findFirst({
    where: { guildId },
  });
  if (!serverSettings) {
    throw new Error('ServerChannelsSettings not found');
  }

  return serverSettings.reminderChannel;
}

export async function setAocSettings(guildId: string, aocKey: string, aocLeaderboardId: string) {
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
}

export async function setHoneypotChannel(guildId: string, channelId: string) {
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
}
