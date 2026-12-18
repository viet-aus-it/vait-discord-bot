import { Collection, MessageFlags } from 'discord.js';
import type { GuildMember, Message } from 'discord.js';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { getDbClient } from '../../shared/db';
import { birthday, user } from '../../shared/db/schema/schema';
import { sydney } from '../../shared/lib/date';
import { execute } from './upcoming';

describe('birthday upcoming', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  chatInputCommandInteractionTest('handles birthday upcoming privately', async ({ interaction }) => {
    await execute(interaction);
    expect(interaction.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(interaction.editReply).toHaveBeenCalledWith({ content: 'No upcoming birthdays.', allowedMentions: { parse: [] } });
    expect(interaction.guild!.members.fetch).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60000 - 1);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });
  chatInputCommandInteractionTest('dismisses every ephemeral upcoming page by its own message ID', async ({ interaction }) => {
    const [, month, day] = sydney(new Date()).date.split('-').map(Number);
    const db = getDbClient();
    const ids = Array.from({ length: 200 }, (_, index) => String(100_000_000_000_000_000n + BigInt(index)));
    await db.insert(user).values(ids.map((id) => ({ id })));
    await db.insert(birthday).values(ids.map((userId) => ({ userId, day, month, guildId: interaction.guildId! })));
    const member = mockDeep<GuildMember>();
    interaction
      .guild!.members.fetch.mockResolvedValueOnce(new Collection(ids.slice(0, 100).map((id) => [id, member])))
      .mockResolvedValueOnce(new Collection(ids.slice(100).map((id) => [id, member])));
    const second = mockDeep<Message>();
    second.id = 'page-2';
    const third = mockDeep<Message>();
    third.id = 'page-3';
    interaction.followUp.mockResolvedValueOnce(second).mockResolvedValueOnce(third);
    await execute(interaction);
    expect(interaction.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(interaction.followUp).toHaveBeenCalledTimes(2);
    expect(interaction.guild!.members.fetch).toHaveBeenCalledTimes(2);
    expect(interaction.guild!.members.fetch).toHaveBeenNthCalledWith(1, { user: ids.slice(0, 100), withPresences: false });
    expect(interaction.guild!.members.fetch).toHaveBeenNthCalledWith(2, { user: ids.slice(100), withPresences: false });
    const ephemeralPage = { flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } };
    expect(interaction.followUp).toHaveBeenNthCalledWith(1, expect.objectContaining(ephemeralPage));
    expect(interaction.followUp).toHaveBeenNthCalledWith(2, expect.objectContaining(ephemeralPage));
    await vi.advanceTimersByTimeAsync(59_999);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply.mock.calls).toEqual([['@original'], ['page-2'], ['page-3']]);
  });
});
