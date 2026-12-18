import type { User } from 'discord.js';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { getBirthday, saveBirthday } from '../birthday/utils';
import { execute } from './remove';

describe('birthday-admin remove', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  chatInputCommandInteractionTest('handles remove and dismisses its result', async ({ interaction }) => {
    await saveBirthday(interaction.guildId!, 'birthday-target', { day: 1, month: 1, birthYear: 1987, showAge: false });
    const user = mockDeep<User>();
    user.id = 'birthday-target';
    interaction.options.getUser.mockReturnValue(user);
    await execute(interaction);
    expect(await getBirthday(interaction.guildId!, 'birthday-target')).toBeUndefined();
    expect(JSON.stringify(interaction.editReply.mock.calls)).not.toContain('1987');
    await vi.advanceTimersByTimeAsync(5000 - 1);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });
});
