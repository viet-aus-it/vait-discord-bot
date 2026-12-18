import { Collection, DiscordAPIError, RESTJSONErrorCodes } from 'discord.js';
import type { FetchMemberOptions, Guild, GuildMember } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { getCurrentMemberIds } from './repository';

describe('birthday membership', () => {
  it('does not request members for an empty list', async () => {
    const guild = mockDeep<Guild>();
    await expect(getCurrentMemberIds(guild, [])).resolves.toEqual(new Set());
    expect(guild.members.fetch).not.toHaveBeenCalled();
  });

  it('deduplicates candidates and ignores unrelated members in the response', async () => {
    const guild = mockDeep<Guild>();
    const member = mockDeep<GuildMember>();
    guild.members.fetch.mockResolvedValue(
      new Collection([
        ['111', member],
        ['222', member],
        ['999', member],
      ])
    );

    await expect(getCurrentMemberIds(guild, ['111', '111', '222'])).resolves.toEqual(new Set(['111', '222']));
    expect(guild.members.fetch).toHaveBeenCalledExactlyOnceWith({ user: ['111', '222'], withPresences: false });
  });

  it('confirms departed members using REST and includes them again after they return', async () => {
    const guild = mockDeep<Guild>();
    const member = mockDeep<GuildMember>();
    guild.members.fetch
      .mockResolvedValueOnce(new Collection([['111', member]]))
      .mockRejectedValueOnce(
        new DiscordAPIError(
          { code: RESTJSONErrorCodes.UnknownMember, message: 'Unknown Member' },
          RESTJSONErrorCodes.UnknownMember,
          404,
          'GET',
          'https://discord.com/api',
          {}
        )
      )
      .mockResolvedValueOnce(
        new Collection([
          ['111', member],
          ['222', member],
        ])
      );

    await expect(getCurrentMemberIds(guild, ['111', '222'])).resolves.toEqual(new Set(['111']));
    expect(guild.members.fetch).toHaveBeenNthCalledWith(2, { user: '222', force: true });
    await expect(getCurrentMemberIds(guild, ['111', '222'])).resolves.toEqual(new Set(['111', '222']));
    expect(guild.members.fetch).toHaveBeenCalledTimes(3);
  });

  it('recovers a current member omitted from a Gateway result through REST', async () => {
    const guild = mockDeep<Guild>();
    guild.members.fetch.mockResolvedValueOnce(new Collection());
    vi.mocked<(options: FetchMemberOptions) => Promise<GuildMember>>(guild.members.fetch).mockResolvedValueOnce(mockDeep<GuildMember>());
    await expect(getCurrentMemberIds(guild, ['111'])).resolves.toEqual(new Set(['111']));
    expect(guild.members.fetch).toHaveBeenNthCalledWith(2, { user: '111', force: true });
  });

  it('propagates a failed Gateway request without treating anyone as departed', async () => {
    const guild = mockDeep<Guild>();
    guild.members.fetch.mockRejectedValue(new Error('Gateway timeout'));
    await expect(getCurrentMemberIds(guild, ['111'])).rejects.toThrow('Gateway timeout');
    expect(guild.members.fetch).toHaveBeenCalledOnce();
  });
});
