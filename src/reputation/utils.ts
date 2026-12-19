import { eq, sql } from 'drizzle-orm';

import { getOrCreateUser } from '../member/utils';
import { type DbTransaction, getDbClient } from '../shared/db';
import { reputationLog, reputationThreadAward, user } from '../shared/db/schema/schema';

type NumberAdjustment = { increment: number } | { decrement: number } | { set: number };

const getAdjustmentOperation = (adjustment: NumberAdjustment) =>
  Object.entries(adjustment).map(([key, value]) => {
    return { operation: key, value };
  })[0];

interface IUpdateRep {
  fromUserId: string;
  toUserId: string;
  adjustment: { reputation: NumberAdjustment };
}

const applyRepUpdate = async ({ fromUserId, toUserId, adjustment }: IUpdateRep, tx: DbTransaction) => {
  const operation = getAdjustmentOperation(adjustment.reputation);
  const reputationUpdate =
    'increment' in adjustment.reputation
      ? sql`${user.reputation} + ${adjustment.reputation.increment}`
      : 'decrement' in adjustment.reputation
        ? sql`${user.reputation} - ${adjustment.reputation.decrement}`
        : adjustment.reputation.set;

  const [updatedUser] = await tx.update(user).set({ reputation: reputationUpdate }).where(eq(user.id, toUserId)).returning();
  await tx.insert(reputationLog).values({ fromUserId, toUserId, operation });
  return updatedUser;
};

export const updateRep = (input: IUpdateRep, tx?: DbTransaction) =>
  tx ? applyRepUpdate(input, tx) : getDbClient().transaction((transaction) => applyRepUpdate(input, transaction));

export const plusRep = async (fromUserId: string, toUserId: string, tx?: DbTransaction) => {
  // Thread awards create all user rows in lock order before applying increments.
  if (!tx) {
    await getOrCreateUser(fromUserId);
    await getOrCreateUser(toUserId);
  }
  return updateRep({ fromUserId, toUserId, adjustment: { reputation: { increment: 1 } } }, tx);
};

export const awardThreadReputation = (threadId: string, userId: string, recipientIds: ReadonlySet<string>) =>
  getDbClient().transaction(async (tx) => {
    // Consistent lock order allows independent awards with overlapping members.
    const recipients = [...recipientIds].sort();
    for (const id of [userId, ...recipients].sort()) await getOrCreateUser(id, tx);

    const [award] = await tx.insert(reputationThreadAward).values({ threadId, userId }).onConflictDoNothing().returning();
    if (!award) return false;

    for (const id of recipients) await plusRep(userId, id, tx);
    return true;
  });

export const resetThreadReputation = async (threadId: string) => {
  const result = await getDbClient().delete(reputationThreadAward).where(eq(reputationThreadAward.threadId, threadId));
  return result.rowCount ?? 0;
};

export const getRepLeaderboard = async (size: number) => {
  const db = getDbClient();

  return db.query.user.findMany({
    where: { reputation: { gt: 0 } },
    orderBy: { reputation: 'desc' },
    columns: {
      id: true,
      reputation: true,
    },
    limit: size,
  });
};
