import {
  type APIRole,
  Collection,
  type GuildMember,
  type GuildTextBasedChannel,
  MessageFlags,
  type Role,
  type ThreadMember,
  type ThreadMemberManager,
} from 'discord.js';
import { describe, expect } from 'vitest';
import { type DeepMockProxy, mockDeep } from 'vitest-mock-extended';

import command from '.';
import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';

describe('Remove users who have the role', () => {
  chatInputCommandInteractionTest('should reply with an error message if the command is not executed in a thread', async ({ interaction }) => {
    interaction.channel?.isThread.mockReturnValueOnce(false);

    await command.execute(interaction);

    expect(interaction.reply).toHaveBeenCalledWith({
      content: "You can't remove all users from entire channel. This command only works in a thread.",
      flags: MessageFlags.Ephemeral,
    });
  });

  chatInputCommandInteractionTest('should remove all users from the thread with the matching role', async ({ interaction }) => {
    const fakeRoles = new Collection<string, Role>();
    fakeRoles.set('1', Object.assign(mockDeep<Role>(), { id: 'role-id', name: 'name' }));
    const guildMemberWithRoles = () => {
      const guildMember = mockDeep<GuildMember>();
      Object.defineProperty(guildMember, 'roles', { value: { cache: fakeRoles } });
      return guildMember;
    };
    const mockMembers = new Collection<string, ThreadMember>();
    mockMembers.set(
      '1',
      Object.assign(mockDeep<ThreadMember>(), {
        id: 'user1-id',
        guildMember: guildMemberWithRoles(),
      })
    );
    mockMembers.set(
      '2',
      Object.assign(mockDeep<ThreadMember>(), {
        id: 'user2-id',
        guildMember: guildMemberWithRoles(),
      })
    );
    mockMembers.set(
      '3',
      Object.assign(mockDeep<ThreadMember>(), {
        id: 'user3-id',
        guildMember: guildMemberWithRoles(),
      })
    );

    interaction.channel?.isTextBased.mockReturnValueOnce(true);
    interaction.channel?.isThread.mockReturnValueOnce(true);
    ((interaction.channel as GuildTextBasedChannel).members as DeepMockProxy<ThreadMemberManager>).fetch.mockResolvedValueOnce(mockMembers);
    interaction.options.getRole.mockReturnValueOnce(
      Object.assign(mockDeep<APIRole>(), {
        id: 'role-id',
        name: 'name',
      })
    );

    await command.execute(interaction);

    expect(interaction.deferReply).toHaveBeenCalled();
    expect(interaction.editReply).toHaveBeenCalled();
  });

  chatInputCommandInteractionTest('should report a failure if removing members rejects', async ({ interaction }) => {
    interaction.channel?.isThread.mockReturnValueOnce(true);
    ((interaction.channel as GuildTextBasedChannel).members as DeepMockProxy<ThreadMemberManager>).fetch.mockRejectedValueOnce(new Error('discord down'));
    interaction.options.getRole.mockReturnValueOnce(Object.assign(mockDeep<APIRole>(), { id: 'role-id', name: 'name' }));

    await command.execute(interaction);

    expect(interaction.editReply).toHaveBeenCalledWith('Cannot remove users. Please try again later.');
  });
});
