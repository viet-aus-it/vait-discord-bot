import { eq } from 'drizzle-orm';

import { getDbClient } from '../../clients/db';
import { aocLeaderboard, ServerChannelsSettingsSelect } from '../../clients/db/schema/schema';
import { logger } from '../../utils/logger';
import { fetchLeaderboard } from './client';
import type { AocLeaderboard } from './schema';

export async function getAocSettings(guildId: string) {
  const db = getDbClient();
  return db.query.serverChannelsSettings.findFirst({
    where: { guildId },
    columns: {
      guildId: true,
      aocKey: true,
      aocLeaderboardId: true,
    },
  });
}

export async function saveLeaderboard(guildId: string, aocLeaderboardResponse: AocLeaderboard) {
  const db = getDbClient();
  const [row] = await db
    .insert(aocLeaderboard)
    .values({ guildId, result: aocLeaderboardResponse })
    .onConflictDoUpdate({
      target: aocLeaderboard.guildId,
      set: { updatedAt: new Date(), result: aocLeaderboardResponse },
    })
    .returning({ result: aocLeaderboard.result, updatedAt: aocLeaderboard.updatedAt });

  return row;
}

type AocSettings = Pick<ServerChannelsSettingsSelect, 'aocKey' | 'aocLeaderboardId' | 'guildId'>;
export async function fetchAndSaveLeaderboard(year: number, { aocKey, aocLeaderboardId, guildId }: AocSettings) {
  if (!aocKey || !aocLeaderboardId) {
    const errorMessage = 'Cannot fetch leaderboard without key and leaderboard id';
    logger.warn(`[fetch-and-save-leaderboard]: ${errorMessage}!`);
    throw new Error(errorMessage);
  }
  const aocLeaderboardResponse = await fetchLeaderboard(aocKey, aocLeaderboardId, year);

  const savedResult = await saveLeaderboard(guildId, aocLeaderboardResponse);

  return savedResult;
}

export async function getSavedLeaderboard(guildId: string) {
  const db = getDbClient();
  return db.query.aocLeaderboard.findFirst({
    where: { guildId },
    columns: { result: true, updatedAt: true },
  });
}

export async function deleteLeaderboard(guildId: string) {
  const db = getDbClient();
  return db.delete(aocLeaderboard).where(eq(aocLeaderboard.guildId, guildId));
}
