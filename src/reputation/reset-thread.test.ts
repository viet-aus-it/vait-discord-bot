import { ChannelType, Collection, type GuildMember, MessageFlags, PermissionFlagsBits, PermissionsBitField, type Role, type ThreadMember } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { seedUser } from '../../test/fixtures/db-seed';
import { getDbClient } from '../shared/db';
import { reputationLog, reputationThreadAward, user } from '../shared/db/schema/schema';
import command, { execute as route } from './command';
import { execute as giveThread } from './give-thread';
import { execute } from './reset-thread';

const threadId = '1000';
const otherThreadId = '1001';
const getAwards = () => getDbClient().select().from(reputationThreadAward);

const resetTest = chatInputCommandInteractionTest.extend<{ member: GuildMember }>({
  member: async ({ interaction, thread }, use) => {
    const member = Object.assign(mockDeep<GuildMember>(), { permissions: new PermissionsBitField(PermissionFlagsBits.Administrator) });
    interaction.member = member;
    interaction.user.id = '1';
    Object.assign(interaction.user, { displayName: 'Jack' });
    interaction.inCachedGuild.mockReturnValue(true);
    interaction.options.getSubcommand.mockReturnValue('reset-thread');
    thread.id = threadId;
    thread.isThread.mockReturnValue(true);
    Object.assign(interaction, { channel: thread });
    await use(member);
  },
});

describe('reset-thread', () => {
  it('registers a parameterless subcommand without restricting the parent command', () => {
    const data = command.data.toJSON();
    expect(data.default_member_permissions).toBeUndefined();
    expect(data.options).toContainEqual(expect.objectContaining({ name: 'reset-thread', options: [] }));
  });

  resetTest('lets an administrator reset only the current thread and preserves scores and logs', async ({ interaction, member }) => {
    expect(member.permissions.has(PermissionFlagsBits.Administrator)).toBe(true);
    const db = getDbClient();
    const giver = await seedUser('1', 2);
    const recipient = await seedUser('2', 4);
    const [log] = await db
      .insert(reputationLog)
      .values({ fromUserId: '1', toUserId: '2', operation: { operation: 'increment', value: 1 } })
      .returning();
    await db.insert(reputationThreadAward).values([
      { threadId, userId: '1' },
      { threadId, userId: '2' },
      { threadId: otherThreadId, userId: '1' },
    ]);

    await route(interaction);

    expect(interaction.deferReply).toHaveBeenCalledExactlyOnceWith({ flags: MessageFlags.Ephemeral });
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith('Reset 2 thread reputation allowances. Previous awards still count.');
    expect(interaction.followUp).not.toHaveBeenCalled();
    expect(await getAwards()).toEqual([expect.objectContaining({ threadId: otherThreadId, userId: '1' })]);
    expect(await db.select().from(user).orderBy(user.id)).toEqual([giver, recipient]);
    expect(await db.select().from(reputationLog)).toEqual([log]);
  });

  resetTest('denies a regular member privately and preserves allowances', async ({ interaction, member }) => {
    member.permissions.remove(PermissionFlagsBits.Administrator);
    await seedUser('1');
    await getDbClient().insert(reputationThreadAward).values({ threadId, userId: '1' });

    await route(interaction);

    expect(interaction.reply).toHaveBeenCalledExactlyOnceWith({
      content: 'Administrator permission is required in this server.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    expect(await getAwards()).toHaveLength(1);
  });

  resetTest('denies a moderator without administrator permission', async ({ interaction, member }) => {
    member.permissions.remove(PermissionFlagsBits.Administrator).add(PermissionFlagsBits.ManageThreads);
    const moderator = Object.assign(mockDeep<Role>(), { name: 'moderator' });
    Object.assign(member.roles, { cache: new Collection([['10', moderator]]) });

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledExactlyOnceWith({
      content: 'Administrator permission is required in this server.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
  });

  resetTest('rejects execution outside a thread privately', async ({ interaction, channel, member }) => {
    expect(member.permissions.has(PermissionFlagsBits.Administrator)).toBe(true);
    channel.isThread.mockReturnValue(false);
    Object.assign(interaction, { channel });

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledExactlyOnceWith({
      content: 'This command can only be used inside a thread.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
  });

  resetTest('lets a member give again after an administrator resets a forum post', async ({ interaction, member, thread }) => {
    thread.parent!.type = ChannelType.GuildForum;
    const recipient = mockDeep<ThreadMember>();
    recipient.guildMember!.user.bot = false;
    thread.members.fetch.mockResolvedValue(new Collection([['2', recipient]]));
    member.permissions.remove(PermissionFlagsBits.Administrator);
    await giveThread(interaction);

    member.permissions.add(PermissionFlagsBits.Administrator);
    await execute(interaction);
    expect(interaction.editReply).toHaveBeenLastCalledWith('Reset 1 thread reputation allowance. Previous awards still count.');
    expect(await getAwards()).toEqual([]);

    member.permissions.remove(PermissionFlagsBits.Administrator);
    await giveThread(interaction);

    expect(interaction.followUp).toHaveBeenCalledTimes(2);
    expect(await getAwards()).toHaveLength(1);
    expect(await getDbClient().query.user.findFirst({ where: { id: '2' } })).toMatchObject({ reputation: 2 });
    expect(await getDbClient().select().from(reputationLog)).toHaveLength(2);
  });

  resetTest('privately reports zero deleted records', async ({ interaction, member }) => {
    expect(member.permissions.has(PermissionFlagsBits.Administrator)).toBe(true);

    await execute(interaction);

    expect(interaction.deferReply).toHaveBeenCalledExactlyOnceWith({ flags: MessageFlags.Ephemeral });
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith('Reset 0 thread reputation allowances. Previous awards still count.');
  });

  resetTest('reports database failures privately', async ({ interaction, member }) => {
    expect(member.permissions.has(PermissionFlagsBits.Administrator)).toBe(true);
    const db = getDbClient();
    await seedUser('1');
    await db.insert(reputationThreadAward).values({ threadId, userId: '1' });
    const deleteAward = vi.spyOn(db, 'delete').mockImplementationOnce(() => {
      throw new Error('Database unavailable');
    });

    await execute(interaction);

    deleteAward.mockRestore();
    expect(interaction.deferReply).toHaveBeenCalledExactlyOnceWith({ flags: MessageFlags.Ephemeral });
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith('Unable to reset thread reputation eligibility. Please try again later.');
    expect(await getAwards()).toHaveLength(1);
  });
});
