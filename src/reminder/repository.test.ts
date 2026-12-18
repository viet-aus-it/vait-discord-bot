import { addHours, getUnixTime } from 'date-fns';
import { describe, expect, it } from 'vitest';

import { getDbClient } from '../shared/db';
import { saveReminder } from './repository';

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
