import { getUnixTime, isAfter, isEqual } from 'date-fns';
import { and, eq, inArray } from 'drizzle-orm';

import { getOrCreateUser } from '../member/utils';
import { getDbClient } from '../shared/db';
import { type ReminderSelect, reminder } from '../shared/db/schema/schema';

type SaveReminderInput = {
  userId: string;
  guildId: string;
  message: string;
  timestamp: number;
};
export const saveReminder = async ({ userId, guildId, message, timestamp }: SaveReminderInput) => {
  const currentDate = getUnixTime(new Date());
  if (isAfter(currentDate, timestamp) || isEqual(currentDate, timestamp)) {
    throw new Error('EXPIRED DATE');
  }

  const db = getDbClient();
  // Reminder.userId has an FK to User, so first-time users must exist before the insert.
  await getOrCreateUser(userId);
  const [row] = await db.insert(reminder).values({ userId, guildId, onTimestamp: timestamp, message }).returning();

  return row;
};

type UpdateReminderInput = {
  userId: string;
  guildId: string;
  reminderId: string;
  message?: string;
  timestamp?: number;
};
export const updateReminder = async ({ userId, guildId, reminderId, message, timestamp }: UpdateReminderInput) => {
  const currentDate = getUnixTime(new Date());
  if (timestamp && (isAfter(currentDate, timestamp) || isEqual(currentDate, timestamp))) {
    throw new Error('EXPIRED DATE');
  }

  // The caller already rejects an empty update, but Drizzle cannot build an empty SET clause.
  if (message === undefined && timestamp === undefined) {
    throw new Error('Nothing to update');
  }

  const db = getDbClient();
  const [row] = await db
    .update(reminder)
    .set({
      ...(message === undefined ? {} : { message }),
      ...(timestamp === undefined ? {} : { onTimestamp: timestamp }),
    })
    .where(and(eq(reminder.id, reminderId), eq(reminder.userId, userId), eq(reminder.guildId, guildId)))
    .returning();

  if (!row) {
    throw new Error('Reminder not found');
  }

  return row;
};

export const getUserReminders = async (userId: string, guildId: string) => {
  const db = getDbClient();
  return db.query.reminder.findMany({
    where: { userId, guildId, onTimestamp: { gte: getUnixTime(new Date()) } },
  });
};

type RemoveReminderInput = {
  userId: string;
  guildId: string;
  reminderId: string;
};
export const removeReminder = async ({ userId, guildId, reminderId }: RemoveReminderInput) => {
  const db = getDbClient();
  await db.delete(reminder).where(and(eq(reminder.userId, userId), eq(reminder.guildId, guildId), eq(reminder.id, reminderId)));

  return;
};

export const formatReminderMessage = ({ userId, message, onTimestamp }: ReminderSelect) => {
  return `Reminder for <@${userId}> on <t:${onTimestamp}> \nmessage: ${message}`;
};

export const getReminderByTime = async (timestamp: number) => {
  const db = getDbClient();
  return db.query.reminder.findMany({ where: { onTimestamp: { lte: timestamp } } });
};

export const removeReminders = async (reminders: ReminderSelect[]) => {
  const db = getDbClient();
  return db.delete(reminder).where(
    inArray(
      reminder.id,
      reminders.map((r) => r.id)
    )
  );
};
