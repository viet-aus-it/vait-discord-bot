import { getDbClient } from '../shared/db';
import { user } from '../shared/db/schema/schema';

// Rows are created on first touch so features like birthdays and reminders can
// reference a member without requiring a prior registration step.
export const getOrCreateUser = async (userId: string) => {
  const db = getDbClient();

  let userRow = await db.query.user.findFirst({ where: { id: userId } });
  if (!userRow) {
    const [created] = await db.insert(user).values({ id: userId }).returning();
    userRow = created;
  }

  return userRow;
};
