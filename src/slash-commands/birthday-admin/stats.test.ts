import { afterEach, beforeEach, describe, expect, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { saveBirthday } from '../birthday/utils';
import { execute } from './stats';

describe('birthday-admin stats', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  chatInputCommandInteractionTest('handles stats and dismisses its result', async ({ interaction }) => {
    await saveBirthday(interaction.guildId!, 'birthday-target', { day: 1, month: 1, birthYear: 1987, showAge: false });
    await execute(interaction);
    expect(interaction.editReply).toHaveBeenCalledWith(expect.stringContaining('Registrations: 1'));
    expect(interaction.editReply.mock.lastCall?.[0]).not.toMatch(/schedule|AEST|AEDT/i);
    expect(JSON.stringify(interaction.editReply.mock.calls)).not.toContain('1987');
    await vi.advanceTimersByTimeAsync(60000 - 1);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });
});
