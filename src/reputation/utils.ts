import { and, eq, gt, inArray, type SQL, sql } from 'drizzle-orm';

import { getDbClient } from '../shared/db';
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
  // Guard folds a precondition into the UPDATE so a read-then-write race cannot push rep below the bound.
  guard?: SQL;
}

// Returns undefined when the guard rejects the row, and no log entry is written in that case.
export const updateRep = async ({ fromUserId, toUserId, adjustment, guard }: IUpdateRep) => {
  const db = getDbClient();

  const operation = getAdjustmentOperation(adjustment.reputation);
  const reputationUpdate =
    'increment' in adjustment.reputation
      ? sql`${user.reputation} + ${adjustment.reputation.increment}`
      : 'decrement' in adjustment.reputation
        ? sql`${user.reputation} - ${adjustment.reputation.decrement}`
        : adjustment.reputation.set;

  return db.transaction(async (tx) => {
    const [updatedUser] = await tx
      .update(user)
      .set({ reputation: reputationUpdate })
      .where(and(eq(user.id, toUserId), guard))
      .returning();
    if (!updatedUser) return undefined;

    await tx.insert(reputationLog).values({ fromUserId, toUserId, operation });
    return updatedUser;
  });
};

// Rep never goes below zero, so a target already at zero yields undefined instead of a negative balance.
export const takeRep = (fromUserId: string, toUserId: string) =>
  updateRep({
    fromUserId,
    toUserId,
    adjustment: { reputation: { decrement: 1 } },
    guard: gt(user.reputation, 0),
  });

// Returns a native Promise (not the query builder thenable) so callers can hand it straight to Result.safe.
export const getUserReputation = async (userId: string) =>
  getDbClient()
    .query.user.findFirst({ where: { id: userId } })
    .execute();

export const awardThreadReputation = async (threadId: string, userId: string, recipientIds: ReadonlySet<string>) => {
  const db = getDbClient();
  // Commit the actor row first so two new actors can award each other without waiting on each other's inserts.
  await db.insert(user).values({ id: userId }).onConflictDoNothing();

  return db.transaction(async (tx) => {
    const [award] = await tx.insert(reputationThreadAward).values({ threadId, userId }).onConflictDoNothing().returning();
    if (!award) return false;

    const recipients = [...recipientIds].sort();
    await tx
      .insert(user)
      .values(recipients.map((id) => ({ id })))
      .onConflictDoNothing();

    // Consistent lock order allows independent awards with overlapping members.
    const lockedRecipients = tx
      .$with('locked_recipients')
      .as(tx.select({ id: user.id }).from(user).where(inArray(user.id, recipients)).orderBy(user.id).for('no key update'));
    const updated = await tx
      .with(lockedRecipients)
      .update(user)
      .set({ reputation: sql`${user.reputation} + 1` })
      .where(inArray(user.id, tx.select({ id: lockedRecipients.id }).from(lockedRecipients)))
      .returning({ id: user.id });

    const operation = getAdjustmentOperation({ increment: 1 });
    await tx.insert(reputationLog).values(updated.map(({ id }) => ({ fromUserId: userId, toUserId: id, operation })));
    return true;
  });
};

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

export const giveRepToUsers = async (fromUserId: string, toUserIds: string[]) => {
  const db = getDbClient();
  // Sorted so concurrent rep writes touch user rows in the same order and avoid deadlocks.
  const sortedToUserIds = [...toUserIds].sort();
  const participantIds = [...new Set([fromUserId, ...sortedToUserIds])].sort();

  return db.transaction(async (tx) => {
    await tx
      .insert(user)
      .values(participantIds.map((id) => ({ id })))
      .onConflictDoNothing();

    const updatedUsers = await tx
      .update(user)
      .set({ reputation: sql`${user.reputation} + 1` })
      .where(inArray(user.id, sortedToUserIds))
      .returning({ id: user.id, reputation: user.reputation });

    await tx.insert(reputationLog).values(
      sortedToUserIds.map((toUserId) => ({
        fromUserId,
        toUserId,
        operation: { operation: 'increment', value: 1 },
      }))
    );

    return updatedUsers;
  });
};
