import { getUnixTime, isAfter, isEqual } from 'date-fns';
import { and, eq, inArray } from 'drizzle-orm';

import { getDbClient } from '../../clients';
import { reminder, ReminderSelect } from '../../clients/db/schema/schema';
import { getOrCreateUser } from '../reputation/utils';

type SaveReminderInput = {
  userId: string;
  guildId: string;
  message: string;
  timestamp: number;
};
export async function saveReminder({ userId, guildId, message, timestamp }: SaveReminderInput) {
  const currentDate = getUnixTime(new Date());
  if (isAfter(currentDate, timestamp) || isEqual(currentDate, timestamp)) {
    throw new Error('EXPIRED DATE');
  }

  const db = getDbClient();
  // Reminder.userId has an FK to User, so first-time users must exist before the insert.
  await getOrCreateUser(userId);
  const [row] = await db.insert(reminder).values({ userId, guildId, onTimestamp: timestamp, message }).returning();

  return row;
}

type UpdateReminderInput = {
  userId: string;
  guildId: string;
  reminderId: string;
  message?: string;
  timestamp?: number;
};
export async function updateReminder({ userId, guildId, reminderId, message, timestamp }: UpdateReminderInput) {
  const currentDate = getUnixTime(new Date());
  if (timestamp && (isAfter(currentDate, timestamp) || isEqual(currentDate, timestamp))) {
    throw new Error('EXPIRED DATE');
  }

  const db = getDbClient();
  const foundReminder = await db.query.reminder.findFirst({ where: { id: reminderId, userId, guildId } });
  if (!foundReminder) {
    throw new Error('Reminder not found');
  }

  const [row] = await db
    .update(reminder)
    .set({
      message: message ?? foundReminder.message,
      onTimestamp: timestamp || foundReminder.onTimestamp,
    })
    .where(eq(reminder.id, reminderId))
    .returning();

  return row;
}

export async function getUserReminders(userId: string, guildId: string) {
  const db = getDbClient();
  return db.query.reminder.findMany({
    where: { userId, guildId, onTimestamp: { gte: getUnixTime(new Date()) } },
  });
}

type RemoveReminderInput = {
  userId: string;
  guildId: string;
  reminderId: string;
};
export async function removeReminder({ userId, guildId, reminderId }: RemoveReminderInput) {
  const db = getDbClient();
  await db.delete(reminder).where(and(eq(reminder.userId, userId), eq(reminder.guildId, guildId), eq(reminder.id, reminderId)));

  return;
}

export function formatReminderMessage({ userId, message, onTimestamp }: ReminderSelect) {
  return `Reminder for <@${userId}> on <t:${onTimestamp}> \nmessage: ${message}`;
}

export async function getReminderByTime(timestamp: number) {
  const db = getDbClient();
  return db.query.reminder.findMany({ where: { onTimestamp: { lte: timestamp } } });
}

export async function removeReminders(reminders: ReminderSelect[]) {
  const db = getDbClient();
  return db.delete(reminder).where(
    inArray(
      reminder.id,
      reminders.map((r) => r.id)
    )
  );
}
