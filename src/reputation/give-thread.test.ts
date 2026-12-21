import { ChannelType, Collection, MessageFlags, type PublicThreadChannel, type ThreadMember } from 'discord.js';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { type DeepMockProxy, mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { seedUser } from '../../test/fixtures/db-seed';
import { getDbClient } from '../shared/db';
import { reputationLog, reputationThreadAward, user } from '../shared/db/schema/schema';
import { execute as route } from './command';
import { execute } from './give-thread';
import { awardThreadReputation } from './utils';

const members = (...ids: string[]) =>
  new Collection(
    ids.map((id) => {
      const member = mockDeep<ThreadMember>();
      member.id = id;
      if (id === '8' || id === '199') Object.assign(member, { guildMember: null });
      else member.guildMember!.user.bot = id === '9';
      return [id, member];
    })
  );

const threadTest = chatInputCommandInteractionTest.extend<{ activeThread: DeepMockProxy<PublicThreadChannel> }>({
  activeThread: async ({ thread, interaction }, use) => {
    thread.id = '1000';
    thread.isThread.mockReturnValue(true);
    thread.members.fetch.mockResolvedValue(members('1', '2', '9'));
    Object.assign(interaction, { channel: thread });
    interaction.user.id = '1';
    Object.assign(interaction.user, { displayName: 'Jack' });
    await use(thread);
  },
});

const getUsers = () => getDbClient().select().from(user).orderBy(user.id);
const getLogs = () => getDbClient().select().from(reputationLog).orderBy(reputationLog.toUserId);
const getAwards = () => getDbClient().select().from(reputationThreadAward);

describe('give-thread', () => {
  chatInputCommandInteractionTest('rejects execution outside a thread privately', async ({ interaction }) => {
    interaction.channel?.isThread.mockReturnValue(false);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledExactlyOnceWith({
      content: 'This command can only be used inside a thread.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    expect(await getAwards()).toEqual([]);
  });

  threadTest('awards uncached members once, creates missing users and logs each increment', async ({ interaction, activeThread: thread }) => {
    await seedUser('2', 10);
    thread.members.fetch.mockResolvedValueOnce(members('1', '2', '3', '8', '9'));
    interaction.options.getSubcommand.mockReturnValue('give-thread');

    await route(interaction);

    expect(interaction.deferReply).toHaveBeenCalledExactlyOnceWith({ flags: MessageFlags.Ephemeral });
    expect(interaction.deferReply).toHaveBeenCalledBefore(thread.members.fetch);
    expect(interaction.followUp).toHaveBeenCalledExactlyOnceWith({ content: 'Jack gave 1 rep to 2 thread members.', allowedMentions: { parse: [] } });
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    expect(thread.send).not.toHaveBeenCalled();
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith('Reputation awarded.');
    expect(interaction.editReply).toHaveBeenCalledBefore(interaction.followUp);
    expect(await getUsers()).toEqual([
      { id: '1', reputation: 0 },
      { id: '2', reputation: 11 },
      { id: '3', reputation: 1 },
    ]);
    expect(await getLogs()).toEqual([
      expect.objectContaining({ fromUserId: '1', toUserId: '2', operation: { operation: 'increment', value: 1 } }),
      expect.objectContaining({ fromUserId: '1', toUserId: '3', operation: { operation: 'increment', value: 1 } }),
    ]);
  });

  threadTest('handles a forum post thread', async ({ interaction, activeThread: thread }) => {
    thread.parent!.type = ChannelType.GuildForum;

    await execute(interaction);

    expect(interaction.followUp).toHaveBeenCalledExactlyOnceWith({ content: 'Jack gave 1 rep to 1 thread member.', allowedMentions: { parse: [] } });
    expect(await getLogs()).toHaveLength(1);
  });

  threadTest('paginates past incomplete members and deduplicates across pages', async ({ interaction, activeThread: thread }) => {
    const firstPage = Array.from({ length: 100 }, (_, index) => String(index + 100));
    thread.members.fetch.mockResolvedValueOnce(members(...firstPage)).mockResolvedValueOnce(members('198', '200'));

    await execute(interaction);

    expect(thread.members.fetch).toHaveBeenCalledTimes(2);
    expect(thread.members.fetch).toHaveBeenNthCalledWith(1, { withMember: true, cache: false, limit: 100, after: undefined });
    expect(thread.members.fetch).toHaveBeenNthCalledWith(2, { withMember: true, cache: false, limit: 100, after: '199' });
    expect(interaction.followUp).toHaveBeenCalledExactlyOnceWith({ content: 'Jack gave 1 rep to 100 thread members.', allowedMentions: { parse: [] } });
    expect(await getLogs()).toHaveLength(100);
    expect(await getDbClient().query.user.findFirst({ where: { id: '198' } })).toMatchObject({ reputation: 1 });
    expect(await getDbClient().query.user.findFirst({ where: { id: '199' } })).toBeUndefined();
  });

  threadTest('allows one award per actor and thread', async ({ interaction, activeThread: thread }) => {
    await execute(interaction);
    thread.members.fetch.mockResolvedValueOnce(members('1', '2', '3', '9'));
    await execute(interaction);
    expect(interaction.editReply).toHaveBeenCalledWith('You have already given reputation in this thread.');
    expect(await getDbClient().query.user.findFirst({ where: { id: '3' } })).toBeUndefined();

    interaction.user.id = '2';
    await execute(interaction);
    interaction.user.id = '1';
    thread.id = '1001';
    await execute(interaction);

    expect(interaction.followUp).toHaveBeenCalledTimes(3);
    expect(await getAwards()).toHaveLength(3);
    expect(await getLogs()).toHaveLength(3);
  });

  threadTest('prevents overlapping duplicate invocations from awarding twice', async ({ interaction, activeThread: thread }) => {
    await Promise.all([execute(interaction), execute(interaction)]);

    expect(interaction.followUp).toHaveBeenCalledOnce();
    expect(thread.send).not.toHaveBeenCalled();
    expect(interaction.editReply).toHaveBeenCalledWith('You have already given reputation in this thread.');
    expect(await getAwards()).toHaveLength(1);
    expect(await getLogs()).toHaveLength(1);
  });

  it('awards overlapping recipients when two new actors award each other', async () => {
    await expect(
      Promise.all([awardThreadReputation('1000', '1', new Set(['4', '3', '2'])), awardThreadReputation('1000', '2', new Set(['1', '3', '4']))])
    ).resolves.toEqual([true, true]);

    expect(await getUsers()).toEqual([
      { id: '1', reputation: 1 },
      { id: '2', reputation: 1 },
      { id: '3', reputation: 2 },
      { id: '4', reputation: 2 },
    ]);
    expect(await getLogs()).toHaveLength(6);
    expect(await getAwards()).toHaveLength(2);
  });

  threadTest('allows a retry after a thread has no eligible members', async ({ interaction, activeThread: thread }) => {
    thread.members.fetch.mockResolvedValueOnce(members('1', '8', '9'));

    await execute(interaction);

    expect(interaction.deferReply).toHaveBeenCalledExactlyOnceWith({ flags: MessageFlags.Ephemeral });
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith('There are no eligible members in this thread.');
    expect(interaction.followUp).not.toHaveBeenCalled();
    expect(await getAwards()).toEqual([]);
    expect(await getUsers()).toEqual([]);

    await execute(interaction);
    expect(interaction.followUp).toHaveBeenCalledOnce();
  });

  threadTest('allows a retry after thread member retrieval fails', async ({ interaction, activeThread: thread }) => {
    const firstPage = Array.from({ length: 100 }, (_, index) => String(index + 100));
    thread.members.fetch.mockResolvedValueOnce(members(...firstPage)).mockRejectedValueOnce(new Error('Discord unavailable'));

    await execute(interaction);

    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith('Unable to award reputation. Please try again later.');
    expect(interaction.followUp).not.toHaveBeenCalled();
    expect(await getAwards()).toEqual([]);
    expect(await getUsers()).toEqual([]);

    await execute(interaction);
    expect(interaction.followUp).toHaveBeenCalledOnce();
  });

  threadTest('rolls back recipient creation, increments and the allowance on an audit insert failure', async ({ interaction, activeThread: thread }) => {
    await seedUser('3', 10);
    thread.members.fetch.mockResolvedValue(members('2', '3'));

    const db = getDbClient();
    await db.execute(sql`ALTER TABLE ${reputationLog} ADD CONSTRAINT reject_test_awards CHECK ("toUserId" <> '3')`);
    try {
      await execute(interaction);
    } finally {
      await db.execute(sql`ALTER TABLE ${reputationLog} DROP CONSTRAINT reject_test_awards`);
    }

    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith('Unable to award reputation. Please try again later.');
    expect(interaction.followUp).not.toHaveBeenCalled();
    expect(await getUsers()).toEqual([
      { id: '1', reputation: 0 },
      { id: '3', reputation: 10 },
    ]);
    expect(await getLogs()).toEqual([]);
    expect(await getAwards()).toEqual([]);

    await execute(interaction);
    expect(await getLogs()).toHaveLength(2);
    expect(await getAwards()).toHaveLength(1);
  });

  threadTest('keeps the successful award when publishing fails', async ({ interaction, activeThread: thread }) => {
    interaction.followUp.mockRejectedValueOnce(new Error('Discord unavailable'));

    await execute(interaction);
    await execute(interaction);

    expect(interaction.editReply.mock.calls).toEqual([['Reputation awarded.'], ['You have already given reputation in this thread.']]);
    expect(interaction.followUp).toHaveBeenCalledOnce();
    expect(thread.send).not.toHaveBeenCalled();
    expect(await getDbClient().query.user.findFirst({ where: { id: '2' } })).toMatchObject({ reputation: 1 });
    expect(await getLogs()).toHaveLength(1);
    expect(await getAwards()).toHaveLength(1);
  });
});
