import { Collection, type GuildMember, MessageFlags, type User } from 'discord.js';
import { sql } from 'drizzle-orm';
import { describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { seedUser } from '../../test/fixtures/db-seed';
import { getDbClient } from '../shared/db';
import { execute, thankUserInMessage } from './give-reputation';

describe('rep give', () => {
  describe('Thank user in a message', () => {
    chatInputCommandInteractionTest('should do nothing if bot is saying the keywords', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = true;

      await thankUserInMessage(message);

      expect(message.reply).not.toHaveBeenCalled();
    });

    chatInputCommandInteractionTest('should do nothing if user mention no one', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      message.mentions.users = mockUsers as typeof message.mentions.users;

      await thankUserInMessage(message);

      expect(message.reply).not.toHaveBeenCalled();
    });

    chatInputCommandInteractionTest('should do nothing if only bot is mentioned', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      mockUsers.set('0', Object.assign(mockDeep<User>(), { id: '1', bot: true }));
      message.mentions.users = mockUsers as typeof message.mentions.users;

      await thankUserInMessage(message);

      expect(message.reply).not.toHaveBeenCalled();
    });

    chatInputCommandInteractionTest('should do nothing message if user mention themself', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      mockUsers.set('0', Object.assign(mockDeep<User>(), { id: '0', bot: false }));
      message.mentions.users = mockUsers as typeof message.mentions.users;

      await thankUserInMessage(message);

      expect(message.reply).not.toHaveBeenCalled();
    });

    chatInputCommandInteractionTest('should call reply and add rep if user mention another user', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      mockUsers.set('0', Object.assign(mockDeep<User>(), { id: '1', bot: false }));
      message.mentions.users = mockUsers as typeof message.mentions.users;

      await thankUserInMessage(message);

      expect(message.channel.send).toHaveBeenCalledOnce();
    });

    chatInputCommandInteractionTest('should give rep multiple times if mentions more than one user', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      mockUsers.set('0', Object.assign(mockDeep<User>(), { id: '0', bot: false }));
      mockUsers.set('1', Object.assign(mockDeep<User>(), { id: '1', bot: true }));
      mockUsers.set('2', Object.assign(mockDeep<User>(), { id: '2', bot: false }));
      mockUsers.set('3', Object.assign(mockDeep<User>(), { id: '3', bot: false }));
      message.mentions.users = mockUsers as typeof message.mentions.users;

      await thankUserInMessage(message);

      expect(message.channel.send).toHaveBeenCalledOnce();
    });

    chatInputCommandInteractionTest('should give 1 rep and log one row per mentioned user', async ({ message }) => {
      await seedUser('1', 5);
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      mockUsers.set('1', Object.assign(mockDeep<User>(), { id: '1', bot: false }));
      mockUsers.set('2', Object.assign(mockDeep<User>(), { id: '2', bot: false }));
      mockUsers.set('3', Object.assign(mockDeep<User>(), { id: '3', bot: false }));
      message.mentions.users = mockUsers as typeof message.mentions.users;
      message.guild!.members.cache.get.mockImplementation((key) => Object.assign(mockDeep<GuildMember>(), { displayName: `test${key}` }));

      await thankUserInMessage(message);

      const db = getDbClient();
      expect(await db.query.user.findFirst({ where: { id: '0' } })).toMatchObject({ reputation: 0 });
      expect(await db.query.user.findFirst({ where: { id: '1' } })).toMatchObject({ reputation: 6 });
      expect(await db.query.user.findFirst({ where: { id: '2' } })).toMatchObject({ reputation: 1 });
      expect(await db.query.user.findFirst({ where: { id: '3' } })).toMatchObject({ reputation: 1 });

      const logs = await db.query.reputationLog.findMany();
      expect(logs).toHaveLength(3);
      expect(logs.map((log) => log.toUserId).sort()).toEqual(['1', '2', '3']);
      expect(logs.every((log) => log.fromUserId === '0')).toBe(true);
      expect(logs.map((log) => log.operation)).toEqual([
        { operation: 'increment', value: 1 },
        { operation: 'increment', value: 1 },
        { operation: 'increment', value: 1 },
      ]);

      expect(message.channel.send).toHaveBeenCalledWith(
        ['test0 gave 1 rep to the following users:', 'test1 → 6 reps', 'test2 → 1 reps', 'test3 → 1 reps'].join('\n')
      );
    });

    chatInputCommandInteractionTest('should not grant any rep when the log insert fails', async ({ message }) => {
      await seedUser('1', 5);
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      mockUsers.set('1', Object.assign(mockDeep<User>(), { id: '1', bot: false }));
      mockUsers.set('2', Object.assign(mockDeep<User>(), { id: '2', bot: false }));
      message.mentions.users = mockUsers as typeof message.mentions.users;

      const db = getDbClient();
      await db.execute(sql`CREATE FUNCTION fail_rep_log() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'rep log failure'; END; $$ LANGUAGE plpgsql`);
      await db.execute(sql`CREATE TRIGGER fail_rep_log BEFORE INSERT ON "ReputationLog" FOR EACH ROW EXECUTE FUNCTION fail_rep_log()`);

      try {
        await expect(thankUserInMessage(message)).rejects.toMatchObject({ cause: { message: 'rep log failure' } });
      } finally {
        await db.execute(sql`DROP TRIGGER IF EXISTS fail_rep_log ON "ReputationLog"`);
        await db.execute(sql`DROP FUNCTION IF EXISTS fail_rep_log()`);
      }

      expect(await db.query.user.findFirst({ where: { id: '1' } })).toMatchObject({ reputation: 5 });
      expect(await db.query.user.findFirst({ where: { id: '2' } })).toBeUndefined();
      expect(await db.query.reputationLog.findMany()).toHaveLength(0);
      expect(message.channel.send).not.toHaveBeenCalled();
    });
  });

  describe('Give rep slash command', () => {
    chatInputCommandInteractionTest('should send reject message if user mention themself', async ({ interaction }) => {
      interaction.options.getUser.mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '0', bot: false }));
      interaction.member!.user.id = '0';

      await execute(interaction);

      expect(interaction.reply).toHaveBeenCalledOnce();
      expect(interaction.reply).toHaveBeenCalledWith({ content: 'You cannot give rep to a bot or yourself', flags: MessageFlags.Ephemeral });
    });

    chatInputCommandInteractionTest('should send reject message if user mention a bot', async ({ interaction }) => {
      const mockUser = Object.assign(mockDeep<User>(), { id: '1', bot: true });
      interaction.options.getUser.mockReturnValueOnce(mockUser);

      await execute(interaction);

      expect(interaction.reply).toHaveBeenCalledOnce();
      expect(interaction.reply).toHaveBeenCalledWith({ content: 'You cannot give rep to a bot or yourself', flags: MessageFlags.Ephemeral });
    });

    chatInputCommandInteractionTest('should call reply and add rep if user mention another user', async ({ interaction }) => {
      const mockUser = Object.assign(mockDeep<User>(), { id: '1', bot: false });
      interaction.member!.user.id = '0';
      interaction.options.getUser.mockReturnValueOnce(mockUser);

      await execute(interaction);

      expect(interaction.reply).toHaveBeenCalledOnce();
      const db = getDbClient();
      expect(await db.query.user.findFirst({ where: { id: '1' } })).toMatchObject({ reputation: 1 });
      expect(await db.query.reputationLog.findMany({ where: { fromUserId: '0', toUserId: '1' } })).toHaveLength(1);
    });

    chatInputCommandInteractionTest('should reply ephemerally if giving rep fails', async ({ interaction }) => {
      const mockUser = Object.assign(mockDeep<User>(), { id: '1', bot: false });
      interaction.member!.user.id = '0';
      interaction.options.getUser.mockReturnValueOnce(mockUser);
      vi.spyOn(getDbClient(), 'transaction').mockRejectedValueOnce(new Error('db down'));

      await execute(interaction);

      expect(interaction.reply).toHaveBeenCalledOnce();
      expect(interaction.reply).toHaveBeenCalledWith({ content: 'Cannot give reputation. Please try again later.', flags: MessageFlags.Ephemeral });
    });
  });
});
