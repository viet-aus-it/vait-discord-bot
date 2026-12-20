import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { seedUser } from '../../test/fixtures/db-seed';
import { getDbClient } from '../shared/db';
import { user } from '../shared/db/schema/schema';
import { ensureUsers, getOrCreateUsers } from './utils';

describe('member utils', () => {
  describe('ensureUsers', () => {
    it('should create missing users and leave existing reputation untouched', async () => {
      await seedUser('existing', 7);

      await ensureUsers(['existing', 'fresh']);

      const db = getDbClient();
      expect(await db.query.user.findFirst({ where: { id: 'existing' } })).toMatchObject({ reputation: 7 });
      expect(await db.query.user.findFirst({ where: { id: 'fresh' } })).toMatchObject({ reputation: 0 });
    });

    it('should not throw when the input contains duplicate ids', async () => {
      await expect(ensureUsers(['dup', 'dup', 'dup'])).resolves.toBeUndefined();

      const rows = await getDbClient().select().from(user).where(eq(user.id, 'dup'));
      expect(rows).toHaveLength(1);
    });

    it('should be a no-op when given no ids', async () => {
      await ensureUsers([]);

      expect(await getDbClient().select().from(user)).toHaveLength(0);
    });
  });

  describe('getOrCreateUsers', () => {
    it('should return rows for every unique id and preserve existing reputation', async () => {
      await seedUser('existing', 3);

      const rows = await getOrCreateUsers(['new', 'existing', 'new']);

      expect(rows.map(({ id, reputation }) => ({ id, reputation })).sort((a, b) => a.id.localeCompare(b.id))).toEqual([
        { id: 'existing', reputation: 3 },
        { id: 'new', reputation: 0 },
      ]);
      const stored = await getDbClient().select().from(user);
      expect(stored).toHaveLength(2);
    });

    it('should return an empty array when given no ids', async () => {
      expect(await getOrCreateUsers([])).toEqual([]);
    });
  });
});
