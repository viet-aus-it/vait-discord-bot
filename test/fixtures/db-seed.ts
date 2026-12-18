import { getDbClient } from '../../src/clients/db';
import { aocLeaderboard, birthday, referralCode, reminder, reputationLog, serverChannelsSettings, user } from '../../src/clients/db/schema/schema';

export async function seedUser(id: string, reputation = 0) {
  const db = getDbClient();
  const [row] = await db.insert(user).values({ id, reputation }).returning();
  return row;
}

export async function seedServerSettings(guildId: string, overrides: Record<string, unknown> = {}) {
  const db = getDbClient();
  const [row] = await db
    .insert(serverChannelsSettings)
    .values({ guildId, autobumpThreads: [], ...overrides })
    .returning();
  return row;
}

export async function seedReferralCode(data: { userId: string; guildId: string; service: string; code: string; expiryDate: Date }) {
  const db = getDbClient();
  const [row] = await db.insert(referralCode).values(data).returning();
  return row;
}

export async function seedReminder(data: { userId: string; guildId: string; onTimestamp: number; message: string }) {
  const db = getDbClient();
  const [row] = await db.insert(reminder).values(data).returning();
  return row;
}

export async function cleanDb() {
  const db = getDbClient();
  await db.delete(reputationLog);
  await db.delete(referralCode);
  await db.delete(reminder);
  await db.delete(birthday);
  await db.delete(user);
  await db.delete(aocLeaderboard);
  await db.delete(serverChannelsSettings);
}
