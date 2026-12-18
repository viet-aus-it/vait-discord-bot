import { MessageFlags } from 'discord.js';
import type { GuildMember, User } from 'discord.js';
import { beforeAll, describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import * as member from '../../member';
import { isAdmin } from '../../shared/discord/permission';
import { execute } from './set-reputation';

vi.mock('../../shared/discord/permission');
const mockIsSentFromAdmin = vi.mocked(isAdmin);

describe('rep set', () => {
  beforeAll(() => {
    mockIsSentFromAdmin.mockReturnValue(true);
  });

  chatInputCommandInteractionTest('should reply with an error message if the user is not an admin', async ({ interaction }) => {
    mockIsSentFromAdmin.mockReturnValueOnce(false);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalled();
    expect(interaction.reply).toHaveBeenCalledWith({ content: "You don't have enough permission to run this command.", flags: MessageFlags.Ephemeral });
  });

  chatInputCommandInteractionTest('Should call reply when user mentions another user', async ({ interaction }) => {
    const mockUser = Object.assign(mockDeep<User>(), { id: '0' });
    interaction.member!.user.id = '1';
    interaction.options.getUser.mockReturnValueOnce(mockUser);
    interaction.options.getInteger.mockReturnValueOnce(1234);
    interaction.guild!.members.cache.get.mockImplementation((key) => {
      return Object.assign(mockDeep<GuildMember>(), { displayName: `test${key}` });
    });

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith("test1 just set test0's rep to 1234.\ntest0 → 1234 reps");
  });

  chatInputCommandInteractionTest('should reply ephemerally if seting rep fails', async ({ interaction }) => {
    const mockUser = Object.assign(mockDeep<User>(), { id: '0' });
    interaction.member!.user.id = '1';
    interaction.options.getUser.mockReturnValueOnce(mockUser);
    vi.spyOn(member, 'getOrCreateUser').mockRejectedValueOnce(new Error('db down'));

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith({ content: 'Cannot set reputation. Please try again later.', flags: MessageFlags.Ephemeral });
  });
});
