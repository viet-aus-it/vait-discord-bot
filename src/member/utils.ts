import { sql } from 'drizzle-orm';

import { getDbClient } from '../shared/db';
import { user } from '../shared/db/schema/schema';

// Ids are deduplicated because a single multi-row upsert cannot touch the same row twice.
// Sorting keeps the lock acquisition order stable across concurrent statements.
const toSortedUniqueIds = (ids: string[]) => [...new Set(ids)].sort();

// Only the foreign key must resolve, so DO NOTHING avoids rewriting existing rows on every write.
export const ensureUsers = async (ids: string[]) => {
  const uniqueIds = toSortedUniqueIds(ids);
  if (uniqueIds.length === 0) return;

  await getDbClient()
    .insert(user)
    .values(uniqueIds.map((id) => ({ id })))
    .onConflictDoNothing();
};

// Rows are created on first touch so features like birthdays and reminders can
// reference a member without requiring a prior registration step.
export const getOrCreateUsers = async (ids: string[]) => {
  const uniqueIds = toSortedUniqueIds(ids);
  if (uniqueIds.length === 0) return [];

  return getDbClient()
    .insert(user)
    .values(uniqueIds.map((id) => ({ id })))
    .onConflictDoUpdate({ target: user.id, set: { reputation: sql`${user.reputation}` } })
    .returning();
};
