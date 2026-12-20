import { MessageFlags, type GuildMember, type User } from 'discord.js';
import { beforeAll, describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { seedUser } from '../../test/fixtures/db-seed';
import { getDbClient } from '../shared/db';
import { isAdmin } from '../shared/discord/permission';
import { execute } from './take-reputation';

vi.mock('../shared/discord/permission');
const mockIsSentFromAdmin = vi.mocked(isAdmin);

describe('rep take', () => {
  beforeAll(() => {
    mockIsSentFromAdmin.mockReturnValue(true);
  });

  chatInputCommandInteractionTest('should reply with an error message if the user is not an admin', async ({ interaction }) => {
    mockIsSentFromAdmin.mockReturnValueOnce(false);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalled();
    expect(interaction.reply).toHaveBeenCalledWith({ content: "You don't have enough permission to run this command.", flags: MessageFlags.Ephemeral });
  });

  chatInputCommandInteractionTest('should send a message if the user has 0 rep', async ({ interaction }) => {
    const mockUser = Object.assign(mockDeep<User>(), { id: '0' });
    interaction.member!.user.id = '1';
    interaction.options.getUser.mockReturnValueOnce(mockUser);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledWith('<@0> currently has 0 rep');
    expect(await getDbClient().query.user.findFirst({ where: { id: '0' } })).toMatchObject({ reputation: 0 });
    expect(await getDbClient().query.reputationLog.findMany({ where: { toUserId: '0' } })).toHaveLength(0);
  });

  chatInputCommandInteractionTest('Should call reply when user mentions another user', async ({ interaction }) => {
    await seedUser('1', 10);
    await seedUser('0', 10);

    const mockUser = Object.assign(mockDeep<User>(), { id: '0' });
    interaction.guild!.members.cache.get.mockImplementation((key) => {
      return Object.assign(mockDeep<GuildMember>(), { displayName: `test${key}` });
    });
    interaction.member!.user.id = '1';
    interaction.options.getUser.mockReturnValueOnce(mockUser);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith('test1 took 1 rep from test0.\ntest0 → 9 reps');
    expect(await getDbClient().query.user.findFirst({ where: { id: '0' } })).toMatchObject({ reputation: 9 });
    expect(await getDbClient().query.reputationLog.findMany({ where: { fromUserId: '1', toUserId: '0' } })).toHaveLength(1);
  });

  chatInputCommandInteractionTest('should reply ephemerally if takeing rep fails', async ({ interaction }) => {
    const mockUser = Object.assign(mockDeep<User>(), { id: '0' });
    interaction.member!.user.id = '1';
    interaction.options.getUser.mockReturnValueOnce(mockUser);
    vi.spyOn(getDbClient(), 'transaction').mockRejectedValueOnce(new Error('db down'));

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith({ content: 'Cannot take reputation. Please try again later.', flags: MessageFlags.Ephemeral });
  });
});
