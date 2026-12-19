import { type DbTransaction, getDbClient } from '../shared/db';
import { user } from '../shared/db/schema/schema';

// Rows are created on first touch so features like birthdays and reminders can
// reference a member without requiring a prior registration step.
export const getOrCreateUser = async (userId: string, db: DbTransaction | ReturnType<typeof getDbClient> = getDbClient()) => {
  let userRow = await db.query.user.findFirst({ where: { id: userId } });
  if (!userRow) {
    const [created] = await db.insert(user).values({ id: userId }).onConflictDoNothing().returning();
    userRow = created ?? (await db.query.user.findFirst({ where: { id: userId } }));
  }

  if (!userRow) throw new Error('Could not create user');
  return userRow;
};
