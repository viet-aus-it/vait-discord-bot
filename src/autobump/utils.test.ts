import { describe, expect, it } from 'vitest';

import { seedServerSettings } from '../../test/fixtures/db-seed';
import { getDbClient } from '../shared/db';
import { removeAutobumpThread } from './utils';

describe('autobump utils', () => {
  describe('removeAutobumpThread', () => {
    it('should remove the thread and keep the others', async () => {
      const guildId = 'guild_12345';
      await seedServerSettings(guildId, { autobumpThreads: ['thread_1', 'thread_2'] });

      const threads = await removeAutobumpThread(guildId, 'thread_1');

      expect(threads).toEqual(['thread_2']);
      const db = getDbClient();
      const settings = await db.query.serverChannelsSettings.findFirst({ where: { guildId } });
      expect(settings?.autobumpThreads).toEqual(['thread_2']);
    });

    it('should return an empty array when the last thread is removed', async () => {
      const guildId = 'guild_12345';
      await seedServerSettings(guildId, { autobumpThreads: ['thread_1'] });

      await expect(removeAutobumpThread(guildId, 'thread_1')).resolves.toEqual([]);
    });

    it('should throw if the server settings do not exist', async () => {
      await expect(removeAutobumpThread('missing_guild', 'thread_1')).rejects.toThrow('ServerChannelsSettings not found');
    });
  });
});
