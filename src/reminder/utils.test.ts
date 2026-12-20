import { addHours, getUnixTime } from 'date-fns';
import { describe, expect, it } from 'vitest';

import { seedReminder, seedUser } from '../../test/fixtures/db-seed';
import { getDbClient } from '../shared/db';
import { saveReminder, updateReminder } from './utils';

describe('reminder utils', () => {
  describe('saveReminder', () => {
    it('should save a reminder for a user who has never interacted with the bot', async () => {
      const userId = 'brand_new_user';
      const timestamp = getUnixTime(addHours(new Date(), 1));

      const row = await saveReminder({ userId, guildId: 'guild_12345', message: 'blah', timestamp });

      expect(row.userId).toBe(userId);
      const db = getDbClient();
      expect(await db.query.user.findFirst({ where: { id: userId } })).toBeDefined();
    });
  });

  describe('updateReminder', () => {
    const userId = 'user_12345';
    const guildId = 'guild_12345';
    const futureTimestamp = getUnixTime(addHours(new Date(), 1));

    const seed = async () => {
      await seedUser(userId);
      return seedReminder({ userId, guildId, message: 'old message', onTimestamp: futureTimestamp });
    };

    it('should update only the message when no timestamp is given', async () => {
      const reminder = await seed();

      const row = await updateReminder({ userId, guildId, reminderId: reminder.id, message: 'new message' });

      expect(row.message).toBe('new message');
      expect(row.onTimestamp).toBe(futureTimestamp);
    });

    it('should update only the timestamp when no message is given', async () => {
      const reminder = await seed();
      const newTimestamp = futureTimestamp + 60;

      const row = await updateReminder({ userId, guildId, reminderId: reminder.id, timestamp: newTimestamp });

      expect(row.message).toBe('old message');
      expect(row.onTimestamp).toBe(newTimestamp);
    });

    it('should update both fields when both are given', async () => {
      const reminder = await seed();
      const newTimestamp = futureTimestamp + 60;

      const row = await updateReminder({ userId, guildId, reminderId: reminder.id, message: 'new message', timestamp: newTimestamp });

      expect(row.message).toBe('new message');
      expect(row.onTimestamp).toBe(newTimestamp);
    });

    it('should throw if the reminder does not belong to the user', async () => {
      const reminder = await seed();

      await expect(updateReminder({ userId: 'other_user', guildId, reminderId: reminder.id, message: 'new message' })).rejects.toThrow('Reminder not found');
    });

    it('should throw if there is nothing to update', async () => {
      const reminder = await seed();

      await expect(updateReminder({ userId, guildId, reminderId: reminder.id })).rejects.toThrow('Nothing to update');
    });
  });
});
