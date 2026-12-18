import { Collection, type GuildMember, MessageFlags } from 'discord.js';
import { describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { seedUser } from '../../test/fixtures/db-seed';
import { DEFAULT_LEADERBOARD, execute, MAX_LEADERBOARD } from './leaderboard';
import * as repository from './repository';

describe('rep leaderboard', () => {
  chatInputCommandInteractionTest('Should send reply error if it cannot retrieve the rep leaderboard', async ({ interaction }) => {
    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith('No one has rep to be on the leaderboard, yet.');
  });

  chatInputCommandInteractionTest('Should create a leaderboard entry with nickname if it can be fetched', async ({ interaction }) => {
    const userid = '1';
    await seedUser(userid, 1);

    const mockMembers = new Collection<string, GuildMember>();
    mockMembers.set(userid, Object.assign(mockDeep<GuildMember>(), { nickname: 'sam', displayName: 'sammy' }));
    interaction.guild!.members.fetch.mockResolvedValueOnce(mockMembers);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith(
      `\`\`\`
 # username rep
 1      sam   1
\`\`\``
    );
  });

  chatInputCommandInteractionTest(
    'Should create a leaderboard entry with displayName if it can be fetched and nickname cannot be fetched',
    async ({ interaction }) => {
      const userid = '1';
      await seedUser(userid, 1);

      const mockMembers = new Collection<string, GuildMember>();
      mockMembers.set(userid, Object.assign(mockDeep<GuildMember>(), { nickname: null, displayName: 'sammy' }));
      interaction.guild!.members.fetch.mockResolvedValueOnce(mockMembers);

      await execute(interaction);

      expect(interaction.reply).toHaveBeenCalledOnce();
      expect(interaction.reply).toHaveBeenCalledWith(
        `\`\`\`
 # username rep
 1    sammy   1
\`\`\``
      );
    }
  );

  chatInputCommandInteractionTest('Should create a leaderboard entry with userid if it cannot retrieve the member', async ({ interaction }) => {
    const userid = '1';
    await seedUser(userid, 1);

    const mockMembers = new Collection<string, GuildMember>();
    interaction.guild!.members.fetch.mockResolvedValueOnce(mockMembers);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith(
      `\`\`\`
 # username rep
 1        1   1
\`\`\``
    );
  });

  chatInputCommandInteractionTest('Should send reply with leaderboard with more than 1 record in correct order', async ({ interaction }) => {
    await seedUser('3', 3);
    await seedUser('2', 2);
    await seedUser('1', 1);

    const mockMembers = new Collection<string, GuildMember>();
    mockMembers.set('1', Object.assign(mockDeep<GuildMember>(), { nickname: 'sam' }));
    mockMembers.set('2', Object.assign(mockDeep<GuildMember>(), { nickname: null, displayName: 'sam2' }));
    interaction.guild!.members.fetch.mockResolvedValueOnce(mockMembers);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith(
      `\`\`\`
 # username rep
 1        3   3
 2     sam2   2
 3      sam   1
\`\`\``
    );
  });

  chatInputCommandInteractionTest(`should reject if it goes over MAX of ${MAX_LEADERBOARD}`, async ({ interaction }) => {
    interaction.options.getNumber.mockReturnValueOnce(MAX_LEADERBOARD + 1);

    execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith({ content: `The size is too big. Max is ${MAX_LEADERBOARD}`, flags: MessageFlags.Ephemeral });
  });

  chatInputCommandInteractionTest('Should send reply with leaderboard with provided number', async ({ interaction }) => {
    interaction.options.getNumber.mockReturnValueOnce(3);
    await seedUser('3', 3);
    await seedUser('2', 2);
    await seedUser('1', 1);

    const mockMembers = new Collection<string, GuildMember>();
    mockMembers.set('1', Object.assign(mockDeep<GuildMember>(), { nickname: 'sam' }));
    mockMembers.set('2', Object.assign(mockDeep<GuildMember>(), { nickname: 'sam2' }));
    mockMembers.set('3', Object.assign(mockDeep<GuildMember>(), { nickname: 'sam3' }));
    interaction.guild!.members.fetch.mockResolvedValueOnce(mockMembers);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith(
      `\`\`\`
 # username rep
 1     sam3   3
 2     sam2   2
 3      sam   1
\`\`\``
    );
  });

  chatInputCommandInteractionTest(`should send reply leaderboard with a default of ${DEFAULT_LEADERBOARD}`, async ({ interaction }) => {
    const mockMembers = new Collection<string, GuildMember>();
    for (let i = DEFAULT_LEADERBOARD; i >= 1; i--) {
      await seedUser(`${i}`, i);
      mockMembers.set(`${i}`, Object.assign(mockDeep<GuildMember>(), { nickname: `sam${i}` }));
    }
    interaction.guild!.members.fetch.mockResolvedValueOnce(mockMembers);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith(
      `\`\`\`
 # username rep
 1    sam10  10
 2     sam9   9
 3     sam8   8
 4     sam7   7
 5     sam6   6
 6     sam5   5
 7     sam4   4
 8     sam3   3
 9     sam2   2
10     sam1   1
\`\`\``
    );
  });

  chatInputCommandInteractionTest('should reply ephemerally if the leaderboard query fails', async ({ interaction }) => {
    vi.spyOn(repository, 'getRepLeaderboard').mockRejectedValueOnce(new Error('db down'));

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith({ content: 'Cannot get the leaderboard. Please try again later.', flags: MessageFlags.Ephemeral });
  });

  chatInputCommandInteractionTest('should reply ephemerally if fetching guild members fails', async ({ interaction }) => {
    await seedUser('1', 1);
    interaction.guild!.members.fetch.mockRejectedValueOnce(new Error('discord down'));

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith({ content: 'Cannot get the leaderboard. Please try again later.', flags: MessageFlags.Ephemeral });
  });
});
