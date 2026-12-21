import { eq, inArray, sql } from 'drizzle-orm';

import { getOrCreateUser } from '../member/utils';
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
}

export const updateRep = async ({ fromUserId, toUserId, adjustment }: IUpdateRep) => {
  const db = getDbClient();

  const operation = getAdjustmentOperation(adjustment.reputation);
  const reputationUpdate =
    'increment' in adjustment.reputation
      ? sql`${user.reputation} + ${adjustment.reputation.increment}`
      : 'decrement' in adjustment.reputation
        ? sql`${user.reputation} - ${adjustment.reputation.decrement}`
        : adjustment.reputation.set;

  return db.transaction(async (tx) => {
    const [updatedUser] = await tx.update(user).set({ reputation: reputationUpdate }).where(eq(user.id, toUserId)).returning();
    await tx.insert(reputationLog).values({ fromUserId, toUserId, operation });
    return updatedUser;
  });
};

export const plusRep = async (fromUserId: string, toUserId: string) => {
  await getOrCreateUser(fromUserId);
  await getOrCreateUser(toUserId);
  return updateRep({ fromUserId, toUserId, adjustment: { reputation: { increment: 1 } } });
};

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
